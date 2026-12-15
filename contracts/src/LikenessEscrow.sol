// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

interface IERC20 {
    function transfer(address to, uint256 amount) external returns (bool);
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

/// @title LikenessEscrow
/// @notice Holds brand USDC for face-licensing on Likeness.
///
/// Money flow:
///  1. A brand deposits USDC (ERC-20 interface, 6 decimals) and can withdraw its free balance at any time.
///  2. When a creator approves a license in the app, the operator locks pricePerRender * renders
///     from the brand's free balance for that license.
///  3. When the creator approves an ad, the operator settles one render: the ad file's SHA-256 is
///     recorded on-chain, the creator receives the price minus the platform fee, the treasury the fee.
///  4. When the creator revokes, or the license has expired, whatever is still locked goes back to
///     the brand's free balance. After expiry anyone may trigger this, so funds never depend on the operator.
///
/// Trust model (testnet MVP): the operator relays decisions made by signed-in users in the app.
/// It can only move a brand's deposit into a license (for a creator) and pay that creator per render;
/// it can never send funds to itself or to an arbitrary address.
contract LikenessEscrow {
    enum Status { None, Active, Closed }

    struct License {
        address brand;
        address creator;
        uint128 pricePerRender;
        uint32 rendersAllowed;
        uint32 rendersUsed;
        uint64 expiresAt;
        uint128 locked;
        Status status;
    }

    struct Receipt {
        bytes32 licenseId;
        bytes32 adId;
        address creator;
        uint64 settledAt;
        uint128 amount;
    }

    IERC20 public immutable usdc;
    address public owner;
    address public operator;
    address public treasury;
    uint16 public feeBps;
    bool public paused;

    uint16 public constant MAX_FEE_BPS = 2000; // 20%

    mapping(address => uint256) public balanceOf;     // free (unlocked) balance per brand
    mapping(address => uint256) public lockedOf;      // locked balance per brand, across licenses
    mapping(bytes32 => License) public licenses;
    mapping(bytes32 => bytes32) public adFileHash;    // adId => file hash
    mapping(bytes32 => Receipt) public receipts;      // file hash => receipt

    uint256 private _entered;

    event Deposited(address indexed brand, uint256 amount);
    event Withdrawn(address indexed brand, uint256 amount);
    event LicenseLocked(bytes32 indexed licenseId, address indexed brand, address indexed creator, uint256 pricePerRender, uint256 renders, uint256 expiresAt, uint256 amount);
    event RenderSettled(bytes32 indexed licenseId, bytes32 indexed adId, address indexed creator, bytes32 fileHash, uint256 amount, uint256 fee);
    event LicenseClosed(bytes32 indexed licenseId, address indexed brand, uint256 refunded, bool revoked);
    event OperatorChanged(address operator);
    event TreasuryChanged(address treasury);
    event FeeChanged(uint16 feeBps);
    event Paused(bool paused);
    event OwnershipTransferred(address owner);

    error NotOwner();
    error NotOperator();
    error IsPaused();
    error Reentrancy();
    error ZeroAmount();
    error ZeroAddress();
    error InsufficientBalance();
    error LicenseExists();
    error LicenseNotActive();
    error LicenseExpired();
    error NoRendersLeft();
    error AdAlreadySettled();
    error FileAlreadyRecorded();
    error BadExpiry();
    error BadFee();
    error TransferFailed();
    error NotAllowed();

    modifier onlyOwner() { if (msg.sender != owner) revert NotOwner(); _; }
    modifier onlyOperator() { if (msg.sender != operator) revert NotOperator(); _; }
    modifier whenNotPaused() { if (paused) revert IsPaused(); _; }
    modifier nonReentrant() {
        if (_entered == 1) revert Reentrancy();
        _entered = 1;
        _;
        _entered = 0;
    }

    constructor(IERC20 usdc_, address operator_, address treasury_, uint16 feeBps_) {
        if (address(usdc_) == address(0) || operator_ == address(0) || treasury_ == address(0)) revert ZeroAddress();
        if (feeBps_ > MAX_FEE_BPS) revert BadFee();
        usdc = usdc_;
        owner = msg.sender;
        operator = operator_;
        treasury = treasury_;
        feeBps = feeBps_;
    }

    /* ------------------------------------------------------------------ brand */

    function deposit(uint256 amount) external whenNotPaused nonReentrant {
        if (amount == 0) revert ZeroAmount();
        balanceOf[msg.sender] += amount;
        _pull(msg.sender, amount);
        emit Deposited(msg.sender, amount);
    }

    /// Withdrawing free balance is never paused: brands can always take back unlocked money.
    function withdraw(uint256 amount) external nonReentrant {
        if (amount == 0) revert ZeroAmount();
        if (balanceOf[msg.sender] < amount) revert InsufficientBalance();
        balanceOf[msg.sender] -= amount;
        _push(msg.sender, amount);
        emit Withdrawn(msg.sender, amount);
    }

    /* --------------------------------------------------------------- operator */

    function lockLicense(
        bytes32 licenseId,
        address brand,
        address creator,
        uint128 pricePerRender,
        uint32 renders,
        uint64 expiresAt
    ) external onlyOperator whenNotPaused {
        if (brand == address(0) || creator == address(0)) revert ZeroAddress();
        if (pricePerRender == 0 || renders == 0) revert ZeroAmount();
        if (licenses[licenseId].status != Status.None) revert LicenseExists();
        if (expiresAt <= block.timestamp) revert BadExpiry();
        uint256 amount = uint256(pricePerRender) * renders;
        if (balanceOf[brand] < amount) revert InsufficientBalance();
        balanceOf[brand] -= amount;
        lockedOf[brand] += amount;
        licenses[licenseId] = License({
            brand: brand,
            creator: creator,
            pricePerRender: pricePerRender,
            rendersAllowed: renders,
            rendersUsed: 0,
            expiresAt: expiresAt,
            locked: uint128(amount),
            status: Status.Active
        });
        emit LicenseLocked(licenseId, brand, creator, pricePerRender, renders, expiresAt, amount);
    }

    function settleRender(bytes32 licenseId, bytes32 adId, bytes32 fileHash) external onlyOperator whenNotPaused nonReentrant {
        License storage l = licenses[licenseId];
        if (l.status != Status.Active) revert LicenseNotActive();
        if (block.timestamp >= l.expiresAt) revert LicenseExpired();
        if (l.rendersUsed >= l.rendersAllowed) revert NoRendersLeft();
        if (fileHash == bytes32(0)) revert ZeroAmount();
        if (adFileHash[adId] != bytes32(0)) revert AdAlreadySettled();
        if (receipts[fileHash].settledAt != 0) revert FileAlreadyRecorded();

        uint256 price = l.pricePerRender;
        uint256 fee = price * feeBps / 10_000;
        l.rendersUsed += 1;
        l.locked -= uint128(price);
        lockedOf[l.brand] -= price;
        adFileHash[adId] = fileHash;
        receipts[fileHash] = Receipt({
            licenseId: licenseId,
            adId: adId,
            creator: l.creator,
            settledAt: uint64(block.timestamp),
            amount: uint128(price)
        });

        _push(l.creator, price - fee);
        if (fee > 0) _push(treasury, fee);
        emit RenderSettled(licenseId, adId, l.creator, fileHash, price - fee, fee);
    }

    /// Operator: creator revoked (or the app closes the license). Anyone: after expiry.
    function closeLicense(bytes32 licenseId) external {
        License storage l = licenses[licenseId];
        if (l.status != Status.Active) revert LicenseNotActive();
        bool expired = block.timestamp >= l.expiresAt;
        if (msg.sender != operator && msg.sender != l.creator && !expired) revert NotAllowed();
        uint256 refund = l.locked;
        l.locked = 0;
        l.status = Status.Closed;
        lockedOf[l.brand] -= refund;
        balanceOf[l.brand] += refund;
        emit LicenseClosed(licenseId, l.brand, refund, !expired);
    }

    /* ------------------------------------------------------------------ admin */

    function setOperator(address operator_) external onlyOwner {
        if (operator_ == address(0)) revert ZeroAddress();
        operator = operator_;
        emit OperatorChanged(operator_);
    }

    function setTreasury(address treasury_) external onlyOwner {
        if (treasury_ == address(0)) revert ZeroAddress();
        treasury = treasury_;
        emit TreasuryChanged(treasury_);
    }

    function setFee(uint16 feeBps_) external onlyOwner {
        if (feeBps_ > MAX_FEE_BPS) revert BadFee();
        feeBps = feeBps_;
        emit FeeChanged(feeBps_);
    }

    function setPaused(bool paused_) external onlyOwner {
        paused = paused_;
        emit Paused(paused_);
    }

    function transferOwnership(address owner_) external onlyOwner {
        if (owner_ == address(0)) revert ZeroAddress();
        owner = owner_;
        emit OwnershipTransferred(owner_);
    }

    /* ---------------------------------------------------------------- helpers */

    function _pull(address from, uint256 amount) private {
        if (!usdc.transferFrom(from, address(this), amount)) revert TransferFailed();
    }

    function _push(address to, uint256 amount) private {
        if (!usdc.transfer(to, amount)) revert TransferFailed();
    }
}
