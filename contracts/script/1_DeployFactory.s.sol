// SPDX-License-Identifier: MIT
pragma solidity ^0.8.13;

import "forge-std/Script.sol";
import "forge-std/console2.sol";
import {PredictionMarketFactory} from "../src/PredictionMarketFactory.sol";

/// @notice Deploys the PredictionMarketFactory with USDC and CRE forwarder addresses.
contract DeployFactory is Script {
    function run() external returns (PredictionMarketFactory factory) {
        address usdc = vm.envAddress("USDC_TOKEN");
        address forwarder = vm.envAddress("CRE_FORWARDER");
        uint256 pk = vm.envUint("PRIVATE_KEY");

        vm.startBroadcast(pk);
        factory = new PredictionMarketFactory(usdc, forwarder);
        vm.stopBroadcast();

        console2.log("Factory deployed at:", address(factory));
        console2.log("USDC token:", usdc);
        console2.log("CRE Forwarder:", forwarder);
    }
}
