// SPDX-License-Identifier: MIT
pragma solidity ^0.8.13;

import "forge-std/Script.sol";
import "forge-std/console2.sol";
import {PredictionMarket} from "../src/PredictionMarket.sol";

interface IERC20 { function approve(address spender, uint256 value) external returns (bool); }

/// @notice Approves USDC and buys shares on a prediction market.
contract BuyShares is Script {
    function run() external {
        address marketAddr = vm.envAddress("MARKET");
        uint8 optionIndex = uint8(vm.envUint("OPTION_INDEX"));
        uint256 amount = vm.envUint("AMOUNT"); // raw USDC units (6 decimals)
        uint256 pk = vm.envUint("PRIVATE_KEY");

        PredictionMarket market = PredictionMarket(marketAddr);
        address token = address(market.usdc());

        vm.startBroadcast(pk);
        IERC20(token).approve(marketAddr, amount);
        market.buyShares(optionIndex, amount);
        vm.stopBroadcast();

        console2.log("Bought shares: option=", optionIndex, "amount=", amount);
    }
}
