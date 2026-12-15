// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script, console} from "forge-std/Script.sol";
import {LikenessEscrow, IERC20} from "../src/LikenessEscrow.sol";

/// forge script script/Deploy.s.sol --rpc-url arc_testnet --broadcast
/// Env: OPERATOR_PRIVATE_KEY (deployer = owner = operator), optional TREASURY_ADDRESS, FEE_BPS.
contract Deploy is Script {
    address constant ARC_USDC = 0x3600000000000000000000000000000000000000;

    function run() external returns (LikenessEscrow escrow) {
        uint256 key = vm.envUint("OPERATOR_PRIVATE_KEY");
        address operator = vm.addr(key);
        address treasury = vm.envOr("TREASURY_ADDRESS", operator);
        uint16 fee = uint16(vm.envOr("FEE_BPS", uint256(1000)));
        vm.startBroadcast(key);
        escrow = new LikenessEscrow(IERC20(ARC_USDC), operator, treasury, fee);
        vm.stopBroadcast();
        console.log("LikenessEscrow", address(escrow));
    }
}
