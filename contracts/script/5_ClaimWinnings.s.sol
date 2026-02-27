// SPDX-License-Identifier: MIT
pragma solidity ^0.8.13;

import "forge-std/Script.sol";
import "forge-std/console2.sol";
import {PredictionMarket} from "../src/PredictionMarket.sol";

/// @notice Claims winnings from a settled prediction market.
contract ClaimWinnings is Script {
    function run() external {
        address marketAddr = vm.envAddress("MARKET");
        uint256 pk = vm.envUint("PRIVATE_KEY");

        PredictionMarket market = PredictionMarket(marketAddr);

        vm.startBroadcast(pk);
        market.claimWinnings();
        vm.stopBroadcast();

        console2.log("Claimed winnings from market:", marketAddr);
    }
}
