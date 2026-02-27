// SPDX-License-Identifier: MIT
pragma solidity ^0.8.13;

import "forge-std/Script.sol";
import "forge-std/console2.sol";
import {PredictionMarketFactory} from "../src/PredictionMarketFactory.sol";

/// @notice Creates a new prediction market via the factory.
contract CreateMarket is Script {
    function run() external {
        address factoryAddr = vm.envAddress("FACTORY");
        uint256 pk = vm.envUint("PRIVATE_KEY");

        string[] memory options = new string[](2);
        options[0] = "Yes";
        options[1] = "No";

        string memory question = "Will Sweden win the 2025 Eurovision contest?";
        uint256 endTime = block.timestamp + 3 minutes;

        PredictionMarketFactory factory = PredictionMarketFactory(factoryAddr);

        vm.startBroadcast(pk);
        (uint256 id, address marketAddr) = factory.createMarket(question, endTime, options);
        vm.stopBroadcast();

        console2.log("Market created: id=", id);
        console2.log("Market address:", marketAddr);
        console2.log("Question:", question);
    }
}
