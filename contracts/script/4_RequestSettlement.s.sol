// SPDX-License-Identifier: MIT
pragma solidity ^0.8.13;

import "forge-std/Script.sol";
import "forge-std/console2.sol";
import {PredictionMarketFactory} from "../src/PredictionMarketFactory.sol";

/// @notice Requests CRE AI settlement for a market via the factory.
contract RequestSettlement is Script {
    function run() external {
        address factoryAddr = vm.envAddress("FACTORY");
        uint256 marketId = vm.envUint("MARKET_ID");
        uint256 pk = vm.envUint("PRIVATE_KEY");

        PredictionMarketFactory factory = PredictionMarketFactory(factoryAddr);

        vm.startBroadcast(pk);
        factory.requestSettlement(marketId);
        vm.stopBroadcast();

        console2.log("Settlement requested for market:", marketId);
    }
}
