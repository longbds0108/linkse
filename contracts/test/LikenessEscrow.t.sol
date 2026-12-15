// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {LikenessEscrow, IERC20} from "../src/LikenessEscrow.sol";

contract MockUSDC {
    string public constant symbol = "USDC";
    uint8 public constant decimals = 6;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    function mint(address to, uint256 amount) external { balanceOf[to] += amount; }
    function approve(address spender, uint256 amount) external returns (bool) { allowance[msg.sender][spender] = amount; return true; }
    function transfer(address to, uint256 amount) external returns (bool) {
        require(balanceOf[msg.sender] >= amount, "balance");
        balanceOf[msg.sender] -= amount;
        balanceOf[to] += amount;
        return true;
    }
    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        require(allowance[from][msg.sender] >= amount, "allowance");
        require(balanceOf[from] >= amount, "balance");
        allowance[from][msg.sender] -= amount;
        balanceOf[from] -= amount;
        balanceOf[to] += amount;
        return true;
    }
}

contract LikenessEscrowTest is Test {
    LikenessEscrow escrow;
    MockUSDC usdc;
    address operator = makeAddr("operator");
    address treasury = makeAddr("treasury");
    address brand = makeAddr("brand");
    address creator = makeAddr("creator");
    address stranger = makeAddr("stranger");

    bytes32 constant LIC = keccak256("license-1");
    bytes32 constant AD1 = keccak256("ad-1");
    bytes32 constant AD2 = keccak256("ad-2");
    bytes32 constant FILE1 = keccak256("file-1");
    bytes32 constant FILE2 = keccak256("file-2");
    uint128 constant PRICE = 45e6; // 45 USDC

    function setUp() public {
        usdc = new MockUSDC();
        escrow = new LikenessEscrow(IERC20(address(usdc)), operator, treasury, 1000);
        usdc.mint(brand, 10_000e6);
        vm.prank(brand);
        usdc.approve(address(escrow), type(uint256).max);
    }

    function _deposit(uint256 amount) internal {
        vm.prank(brand);
        escrow.deposit(amount);
    }

    function _lock(uint32 renders, uint64 ttl) internal {
        vm.prank(operator);
        escrow.lockLicense(LIC, brand, creator, PRICE, renders, uint64(block.timestamp) + ttl);
    }

    function test_DepositAndWithdraw() public {
        _deposit(1_000e6);
        assertEq(escrow.balanceOf(brand), 1_000e6);
        assertEq(usdc.balanceOf(address(escrow)), 1_000e6);
        vm.prank(brand);
        escrow.withdraw(400e6);
        assertEq(escrow.balanceOf(brand), 600e6);
        assertEq(usdc.balanceOf(brand), 9_400e6);
    }

    function test_WithdrawMoreThanFreeReverts() public {
        _deposit(100e6);
        vm.prank(brand);
        vm.expectRevert(LikenessEscrow.InsufficientBalance.selector);
        escrow.withdraw(101e6);
    }

    function test_LockMovesFreeToLocked() public {
        _deposit(1_000e6);
        _lock(10, 30 days);
        assertEq(escrow.balanceOf(brand), 1_000e6 - 450e6);
        assertEq(escrow.lockedOf(brand), 450e6);
        (,,,,,, uint128 locked, LikenessEscrow.Status status) = escrow.licenses(LIC);
        assertEq(locked, 450e6);
        assertEq(uint8(status), uint8(LikenessEscrow.Status.Active));
    }

    function test_LockedFundsCannotBeWithdrawn() public {
        _deposit(450e6);
        _lock(10, 30 days);
        vm.prank(brand);
        vm.expectRevert(LikenessEscrow.InsufficientBalance.selector);
        escrow.withdraw(1);
    }

    function test_LockRequiresOperatorAndBalance() public {
        _deposit(100e6);
        vm.prank(stranger);
        vm.expectRevert(LikenessEscrow.NotOperator.selector);
        escrow.lockLicense(LIC, brand, creator, PRICE, 1, uint64(block.timestamp + 1 days));
        vm.prank(operator);
        vm.expectRevert(LikenessEscrow.InsufficientBalance.selector);
        escrow.lockLicense(LIC, brand, creator, PRICE, 3, uint64(block.timestamp + 1 days));
    }

    function test_LockTwiceReverts() public {
        _deposit(1_000e6);
        _lock(2, 1 days);
        vm.prank(operator);
        vm.expectRevert(LikenessEscrow.LicenseExists.selector);
        escrow.lockLicense(LIC, brand, creator, PRICE, 2, uint64(block.timestamp + 1 days));
    }

    function test_SettlePaysCreatorAndTreasury() public {
        _deposit(1_000e6);
        _lock(10, 30 days);
        vm.prank(operator);
        escrow.settleRender(LIC, AD1, FILE1);
        assertEq(usdc.balanceOf(creator), 40.5e6);
        assertEq(usdc.balanceOf(treasury), 4.5e6);
        assertEq(escrow.lockedOf(brand), 405e6);
        assertEq(escrow.adFileHash(AD1), FILE1);
        (bytes32 licenseId, bytes32 adId, address rCreator, uint64 settledAt, uint128 amount) = escrow.receipts(FILE1);
        assertEq(licenseId, LIC);
        assertEq(adId, AD1);
        assertEq(rCreator, creator);
        assertGt(settledAt, 0);
        assertEq(amount, PRICE);
    }

    function test_SettleRejectsDuplicates() public {
        _deposit(1_000e6);
        _lock(10, 30 days);
        vm.startPrank(operator);
        escrow.settleRender(LIC, AD1, FILE1);
        vm.expectRevert(LikenessEscrow.AdAlreadySettled.selector);
        escrow.settleRender(LIC, AD1, FILE2);
        vm.expectRevert(LikenessEscrow.FileAlreadyRecorded.selector);
        escrow.settleRender(LIC, AD2, FILE1);
        vm.stopPrank();
    }

    function test_SettleStopsAtRenderLimit() public {
        _deposit(1_000e6);
        _lock(1, 30 days);
        vm.startPrank(operator);
        escrow.settleRender(LIC, AD1, FILE1);
        vm.expectRevert(LikenessEscrow.NoRendersLeft.selector);
        escrow.settleRender(LIC, AD2, FILE2);
        vm.stopPrank();
    }

    function test_SettleAfterExpiryReverts() public {
        _deposit(1_000e6);
        _lock(5, 1 days);
        vm.warp(block.timestamp + 1 days);
        vm.prank(operator);
        vm.expectRevert(LikenessEscrow.LicenseExpired.selector);
        escrow.settleRender(LIC, AD1, FILE1);
    }

    function test_RevokeRefundsRemaining() public {
        _deposit(1_000e6);
        _lock(10, 30 days);
        vm.prank(operator);
        escrow.settleRender(LIC, AD1, FILE1);
        vm.prank(creator);
        escrow.closeLicense(LIC);
        assertEq(escrow.lockedOf(brand), 0);
        assertEq(escrow.balanceOf(brand), 1_000e6 - 45e6);
        vm.prank(operator);
        vm.expectRevert(LikenessEscrow.LicenseNotActive.selector);
        escrow.settleRender(LIC, AD2, FILE2);
    }

    function test_StrangerCanCloseOnlyAfterExpiry() public {
        _deposit(1_000e6);
        _lock(10, 7 days);
        vm.prank(stranger);
        vm.expectRevert(LikenessEscrow.NotAllowed.selector);
        escrow.closeLicense(LIC);
        vm.warp(block.timestamp + 7 days);
        vm.prank(stranger);
        escrow.closeLicense(LIC);
        assertEq(escrow.balanceOf(brand), 1_000e6);
    }

    function test_PauseBlocksNewMoneyButNotWithdraw() public {
        _deposit(100e6);
        escrow.setPaused(true);
        vm.prank(brand);
        vm.expectRevert(LikenessEscrow.IsPaused.selector);
        escrow.deposit(1e6);
        vm.prank(brand);
        escrow.withdraw(100e6);
        assertEq(usdc.balanceOf(brand), 10_000e6);
    }

    function test_AdminOnlyOwner() public {
        vm.startPrank(stranger);
        vm.expectRevert(LikenessEscrow.NotOwner.selector);
        escrow.setOperator(stranger);
        vm.expectRevert(LikenessEscrow.NotOwner.selector);
        escrow.setFee(100);
        vm.expectRevert(LikenessEscrow.NotOwner.selector);
        escrow.setPaused(true);
        vm.stopPrank();
        vm.expectRevert(LikenessEscrow.BadFee.selector);
        escrow.setFee(2001);
    }

    /// Money is conserved: escrow USDC == free + locked, and every settled render pays exactly the price.
    function testFuzz_Conservation(uint32 renders, uint8 settles, uint96 extra, bool revoke) public {
        renders = uint32(bound(renders, 1, 50));
        uint256 n = bound(settles, 0, renders);
        uint256 total = uint256(PRICE) * renders + bound(extra, 0, 1_000e6);
        usdc.mint(brand, total);
        _deposit(total);
        _lock(renders, 30 days);
        for (uint256 i; i < n; i++) {
            vm.prank(operator);
            escrow.settleRender(LIC, keccak256(abi.encode("ad", i)), keccak256(abi.encode("file", i)));
        }
        if (revoke) {
            vm.prank(operator);
            escrow.closeLicense(LIC);
        }
        assertEq(usdc.balanceOf(address(escrow)), escrow.balanceOf(brand) + escrow.lockedOf(brand));
        assertEq(usdc.balanceOf(creator) + usdc.balanceOf(treasury), n * PRICE);
        assertEq(escrow.balanceOf(brand) + escrow.lockedOf(brand), total - n * PRICE);
    }
}
