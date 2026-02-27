// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Test.sol";
import {PredictionMarket} from "../src/PredictionMarket.sol";
import {PredictionMarketFactory} from "../src/PredictionMarketFactory.sol";
import {MockUSDC} from "../src/mock/MockUSDC.sol";

contract PredictionMarketTest is Test {
    MockUSDC internal usdc;
    PredictionMarketFactory internal factory;

    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal carol = makeAddr("carol");
    address internal forwarderAddress = address(0x15fC6ae953E024d975e77382eEeC56A9101f9F88);

    uint256 internal constant ONE_USDC = 1e6;

    // Events
    event SettlementRequested(uint256 indexed marketId, address indexed marketAddress, string question, string[] options);
    event MarketSettled(uint8 winningOptionIndex, uint16 confidenceBps, string responseId);
    event MarketSettledManually(uint8[] winnerIndices);
    event MarketCancelled(address indexed cancelledBy);
    event SharesBought(address indexed buyer, uint8 optionIndex, uint256 amount);
    event Claimed(address indexed user, uint256 payout);
    event Refunded(address indexed user, uint256 amount);

    function setUp() public {
        usdc = new MockUSDC(1_000_000 * ONE_USDC);
        factory = new PredictionMarketFactory(address(usdc), forwarderAddress);

        usdc.transfer(alice, 10_000 * ONE_USDC);
        usdc.transfer(bob, 10_000 * ONE_USDC);
        usdc.transfer(carol, 10_000 * ONE_USDC);
    }

    // ================================================================
    //                      HELPERS
    // ================================================================

    function _createMarket2Options() internal returns (uint256 id, address marketAddr) {
        string[] memory options = new string[](2);
        options[0] = "Yes";
        options[1] = "No";
        (id, marketAddr) = factory.createMarket("Will ETH reach $5000?", block.timestamp + 1 hours, options);
    }

    function _createMarket3Options() internal returns (uint256 id, address marketAddr) {
        string[] memory options = new string[](3);
        options[0] = "Team A";
        options[1] = "Team B";
        options[2] = "Draw";
        (id, marketAddr) = factory.createMarket("Who wins the match?", block.timestamp + 1 hours, options);
    }

    function _createMarket4Options() internal returns (uint256 id, address marketAddr) {
        string[] memory options = new string[](4);
        options[0] = "Q1";
        options[1] = "Q2";
        options[2] = "Q3";
        options[3] = "Q4";
        (id, marketAddr) = factory.createMarket("When will it happen?", block.timestamp + 1 hours, options);
    }

    function _approveAndBuy(address user, address marketAddr, uint8 optionIndex, uint256 amount) internal {
        vm.startPrank(user);
        usdc.approve(marketAddr, amount);
        PredictionMarket(marketAddr).buyShares(optionIndex, amount);
        vm.stopPrank();
    }

    function _settleViaReport(address marketAddr, uint256 marketId, uint8 winOption, uint16 conf) internal {
        bytes memory report = abi.encode(marketId, winOption, conf, "evidence-123");
        vm.prank(forwarderAddress);
        PredictionMarket(marketAddr).onReport("", report);
    }

    // ================================================================
    //                    MARKET CREATION
    // ================================================================

    function test_createMarket_2options() public {
        (uint256 id, address marketAddr) = _createMarket2Options();
        assertEq(id, 0);
        assertTrue(factory.isValidMarket(marketAddr));

        PredictionMarket market = PredictionMarket(marketAddr);
        assertEq(market.optionCount(), 2);
        assertEq(uint8(market.marketStatus()), uint8(PredictionMarket.Status.Active));
    }

    function test_createMarket_3options() public {
        (uint256 id, address marketAddr) = _createMarket3Options();
        assertEq(id, 0);

        PredictionMarket market = PredictionMarket(marketAddr);
        assertEq(market.optionCount(), 3);
        string[] memory labels = market.getOptionLabels();
        assertEq(labels[0], "Team A");
        assertEq(labels[1], "Team B");
        assertEq(labels[2], "Draw");
    }

    function test_createMarket_4options() public {
        (, address marketAddr) = _createMarket4Options();
        PredictionMarket market = PredictionMarket(marketAddr);
        assertEq(market.optionCount(), 4);
    }

    function test_createMarket_incrementsId() public {
        (uint256 id1,) = _createMarket2Options();
        (uint256 id2,) = _createMarket3Options();
        assertEq(id1, 0);
        assertEq(id2, 1);
        assertEq(factory.getTotalMarkets(), 2);
    }

    function test_createMarket_reverts_1option() public {
        string[] memory options = new string[](1);
        options[0] = "Only";
        vm.expectRevert(PredictionMarketFactory.InvalidOptionsCount.selector);
        factory.createMarket("Q?", block.timestamp + 1 hours, options);
    }

    function test_createMarket_reverts_5options() public {
        string[] memory options = new string[](5);
        for (uint256 i = 0; i < 5; i++) options[i] = string(abi.encodePacked("Opt", vm.toString(i)));
        vm.expectRevert(PredictionMarketFactory.InvalidOptionsCount.selector);
        factory.createMarket("Q?", block.timestamp + 1 hours, options);
    }

    // ================================================================
    //                     BUY / SELL SHARES
    // ================================================================

    function test_buyShares_usdc() public {
        (, address marketAddr) = _createMarket2Options();
        _approveAndBuy(alice, marketAddr, 0, 100 * ONE_USDC);

        PredictionMarket market = PredictionMarket(marketAddr);
        assertEq(market.getUserShares(alice, 0), 100 * ONE_USDC);
        assertEq(market.getTotalPool(), 100 * ONE_USDC);
    }

    function test_buyShares_multipleOptions() public {
        (, address marketAddr) = _createMarket3Options();

        _approveAndBuy(alice, marketAddr, 0, 60 * ONE_USDC);
        _approveAndBuy(bob, marketAddr, 1, 30 * ONE_USDC);
        _approveAndBuy(carol, marketAddr, 2, 10 * ONE_USDC);

        PredictionMarket market = PredictionMarket(marketAddr);
        assertEq(market.getTotalPool(), 100 * ONE_USDC);

        uint256[] memory odds = market.getOdds();
        assertEq(odds[0], 6000); // 60%
        assertEq(odds[1], 3000); // 30%
        assertEq(odds[2], 1000); // 10%
    }

    function test_sellShares() public {
        (, address marketAddr) = _createMarket2Options();
        _approveAndBuy(alice, marketAddr, 0, 100 * ONE_USDC);
        _approveAndBuy(bob, marketAddr, 1, 100 * ONE_USDC);

        uint256 balBefore = usdc.balanceOf(alice);

        vm.prank(alice);
        PredictionMarket(marketAddr).sellShares(0, 50 * ONE_USDC);

        uint256 balAfter = usdc.balanceOf(alice);
        // Alice sells 50 shares of option 0 (100 total for that option, 200 total pool)
        // Payout = 50 * 100 / 200 = 25 USDC
        assertEq(balAfter - balBefore, 25 * ONE_USDC);
    }

    function test_buyShares_reverts_afterEnd() public {
        (, address marketAddr) = _createMarket2Options();
        vm.warp(block.timestamp + 2 hours);

        vm.startPrank(alice);
        usdc.approve(marketAddr, 10 * ONE_USDC);
        vm.expectRevert(PredictionMarket.MarketEnded.selector);
        PredictionMarket(marketAddr).buyShares(0, 10 * ONE_USDC);
        vm.stopPrank();
    }

    function test_buyShares_reverts_invalidOption() public {
        (, address marketAddr) = _createMarket2Options();
        vm.startPrank(alice);
        usdc.approve(marketAddr, 10 * ONE_USDC);
        vm.expectRevert(PredictionMarket.InvalidOption.selector);
        PredictionMarket(marketAddr).buyShares(5, 10 * ONE_USDC);
        vm.stopPrank();
    }

    // ================================================================
    //                    SETTLEMENT REQUEST
    // ================================================================

    function test_requestSettlement_emitsEvent() public {
        (uint256 id, address marketAddr) = _createMarket2Options();
        vm.warp(block.timestamp + 2 hours);

        factory.requestSettlement(id);

        PredictionMarket market = PredictionMarket(marketAddr);
        assertEq(uint8(market.marketStatus()), uint8(PredictionMarket.Status.SettlementRequested));
    }

    function test_requestSettlement_reverts_ifNotExpired() public {
        (uint256 id,) = _createMarket2Options();
        vm.expectRevert(PredictionMarketFactory.MarketNotExpired.selector);
        factory.requestSettlement(id);
    }

    // ================================================================
    //                   CRE SETTLEMENT (onReport)
    // ================================================================

    function test_settlement_via_onReport() public {
        (uint256 id, address marketAddr) = _createMarket2Options();
        _approveAndBuy(alice, marketAddr, 0, 100 * ONE_USDC);
        _approveAndBuy(bob, marketAddr, 1, 50 * ONE_USDC);

        vm.warp(block.timestamp + 2 hours);
        factory.requestSettlement(id);

        _settleViaReport(marketAddr, id, 0, 9500);

        PredictionMarket market = PredictionMarket(marketAddr);
        assertEq(uint8(market.marketStatus()), uint8(PredictionMarket.Status.Settled));
        assertEq(market.winningOptionIndex(), 0);
        assertEq(market.confidenceBps(), 9500);
    }

    function test_settlement_option1_wins() public {
        (uint256 id, address marketAddr) = _createMarket2Options();
        _approveAndBuy(alice, marketAddr, 0, 100 * ONE_USDC);
        _approveAndBuy(bob, marketAddr, 1, 50 * ONE_USDC);

        vm.warp(block.timestamp + 2 hours);
        factory.requestSettlement(id);
        _settleViaReport(marketAddr, id, 1, 8500);

        PredictionMarket market = PredictionMarket(marketAddr);
        assertEq(market.winningOptionIndex(), 1);
    }

    function test_settlement_3options() public {
        (uint256 id, address marketAddr) = _createMarket3Options();
        _approveAndBuy(alice, marketAddr, 0, 50 * ONE_USDC);
        _approveAndBuy(bob, marketAddr, 1, 30 * ONE_USDC);
        _approveAndBuy(carol, marketAddr, 2, 20 * ONE_USDC);

        vm.warp(block.timestamp + 2 hours);
        factory.requestSettlement(id);
        _settleViaReport(marketAddr, id, 2, 7500);

        PredictionMarket market = PredictionMarket(marketAddr);
        assertEq(market.winningOptionIndex(), 2);
        assertEq(uint8(market.marketStatus()), uint8(PredictionMarket.Status.Settled));
    }

    // ================================================================
    //                  INCONCLUSIVE → MANUAL FLOW
    // ================================================================

    function test_inconclusive_then_manual() public {
        (uint256 id, address marketAddr) = _createMarket2Options();
        _approveAndBuy(alice, marketAddr, 0, 100 * ONE_USDC);

        vm.warp(block.timestamp + 2 hours);
        factory.requestSettlement(id);

        // CRE returns INCONCLUSIVE (255)
        _settleViaReport(marketAddr, id, 255, 1000);

        PredictionMarket market = PredictionMarket(marketAddr);
        assertEq(uint8(market.marketStatus()), uint8(PredictionMarket.Status.NeedsManual));

        // Creator manually settles
        uint8[] memory winners = new uint8[](1);
        winners[0] = 0;
        market.settleMarketManually(winners);

        assertEq(uint8(market.marketStatus()), uint8(PredictionMarket.Status.Settled));
    }

    function test_manual_reverts_notNeedsManual() public {
        (uint256 id, address marketAddr) = _createMarket2Options();
        vm.warp(block.timestamp + 2 hours);
        factory.requestSettlement(id);

        PredictionMarket market = PredictionMarket(marketAddr);
        uint8[] memory winners = new uint8[](1);
        winners[0] = 0;
        vm.expectRevert(abi.encodeWithSelector(
            PredictionMarket.ManualSettlementNotAllowed.selector,
            PredictionMarket.Status.SettlementRequested
        ));
        market.settleMarketManually(winners);
    }

    // ================================================================
    //                    CLAIMS & PAYOUTS
    // ================================================================

    function test_claim_singleWinner() public {
        (uint256 id, address marketAddr) = _createMarket2Options();
        _approveAndBuy(alice, marketAddr, 0, 100 * ONE_USDC);
        _approveAndBuy(bob, marketAddr, 1, 50 * ONE_USDC);

        vm.warp(block.timestamp + 2 hours);
        factory.requestSettlement(id);
        _settleViaReport(marketAddr, id, 0, 9000);

        uint256 aliceBefore = usdc.balanceOf(alice);

        vm.prank(alice);
        PredictionMarket(marketAddr).claimWinnings();

        // Alice gets entire pool (150 USDC)
        assertEq(usdc.balanceOf(alice), aliceBefore + 150 * ONE_USDC);
    }

    function test_claim_proportionalSplit() public {
        (uint256 id, address marketAddr) = _createMarket2Options();
        _approveAndBuy(alice, marketAddr, 0, 60 * ONE_USDC);
        _approveAndBuy(carol, marketAddr, 0, 40 * ONE_USDC);
        _approveAndBuy(bob, marketAddr, 1, 100 * ONE_USDC);

        vm.warp(block.timestamp + 2 hours);
        factory.requestSettlement(id);
        _settleViaReport(marketAddr, id, 0, 9000);

        uint256 aliceBefore = usdc.balanceOf(alice);
        uint256 carolBefore = usdc.balanceOf(carol);

        vm.prank(alice);
        PredictionMarket(marketAddr).claimWinnings();
        vm.prank(carol);
        PredictionMarket(marketAddr).claimWinnings();

        // Pool = 200. Winners total = 100. Alice: 60/100*200=120, Carol: 40/100*200=80
        assertEq(usdc.balanceOf(alice), aliceBefore + 120 * ONE_USDC);
        assertEq(usdc.balanceOf(carol), carolBefore + 80 * ONE_USDC);
    }

    function test_claim_reverts_notSettled() public {
        (, address marketAddr) = _createMarket2Options();
        _approveAndBuy(alice, marketAddr, 0, 100 * ONE_USDC);

        vm.prank(alice);
        vm.expectRevert(PredictionMarket.NotSettled.selector);
        PredictionMarket(marketAddr).claimWinnings();
    }

    function test_claim_reverts_loser() public {
        (uint256 id, address marketAddr) = _createMarket2Options();
        _approveAndBuy(alice, marketAddr, 0, 100 * ONE_USDC);
        _approveAndBuy(bob, marketAddr, 1, 50 * ONE_USDC);

        vm.warp(block.timestamp + 2 hours);
        factory.requestSettlement(id);
        _settleViaReport(marketAddr, id, 0, 9000);

        vm.prank(bob);
        vm.expectRevert(PredictionMarket.NothingToClaim.selector);
        PredictionMarket(marketAddr).claimWinnings();
    }

    function test_claim_reverts_doubleClaim() public {
        (uint256 id, address marketAddr) = _createMarket2Options();
        _approveAndBuy(alice, marketAddr, 0, 100 * ONE_USDC);

        vm.warp(block.timestamp + 2 hours);
        factory.requestSettlement(id);
        _settleViaReport(marketAddr, id, 0, 9000);

        vm.startPrank(alice);
        PredictionMarket(marketAddr).claimWinnings();
        vm.expectRevert(PredictionMarket.AlreadyClaimed.selector);
        PredictionMarket(marketAddr).claimWinnings();
        vm.stopPrank();
    }

    // ================================================================
    //                   CANCEL & REFUND
    // ================================================================

    function test_cancel_and_refund() public {
        (, address marketAddr) = _createMarket2Options();
        _approveAndBuy(alice, marketAddr, 0, 100 * ONE_USDC);
        _approveAndBuy(bob, marketAddr, 1, 50 * ONE_USDC);

        // Creator (this test contract) cancels
        PredictionMarket(marketAddr).cancelMarket();
        assertEq(uint8(PredictionMarket(marketAddr).marketStatus()), uint8(PredictionMarket.Status.Cancelled));

        uint256 aliceBefore = usdc.balanceOf(alice);
        uint256 bobBefore = usdc.balanceOf(bob);

        vm.prank(alice);
        PredictionMarket(marketAddr).claimRefund();
        vm.prank(bob);
        PredictionMarket(marketAddr).claimRefund();

        assertEq(usdc.balanceOf(alice), aliceBefore + 100 * ONE_USDC);
        assertEq(usdc.balanceOf(bob), bobBefore + 50 * ONE_USDC);
    }

    function test_refund_reverts_notCancelled() public {
        (, address marketAddr) = _createMarket2Options();
        _approveAndBuy(alice, marketAddr, 0, 100 * ONE_USDC);

        vm.prank(alice);
        vm.expectRevert(PredictionMarket.NotCancelled.selector);
        PredictionMarket(marketAddr).claimRefund();
    }

    function test_refund_reverts_nothing() public {
        (, address marketAddr) = _createMarket2Options();
        PredictionMarket(marketAddr).cancelMarket();

        vm.prank(alice); // alice has no shares
        vm.expectRevert(PredictionMarket.NothingToRefund.selector);
        PredictionMarket(marketAddr).claimRefund();
    }

    // ================================================================
    //                     VIEW FUNCTIONS
    // ================================================================

    function test_getMarketInfo() public {
        (, address marketAddr) = _createMarket3Options();
        _approveAndBuy(alice, marketAddr, 0, 50 * ONE_USDC);
        _approveAndBuy(bob, marketAddr, 1, 30 * ONE_USDC);

        PredictionMarket market = PredictionMarket(marketAddr);
        (
            address _creator,
            uint256 _marketId,
            string memory _question,
            ,
            ,
            PredictionMarket.Status _status,
            uint8 _optionCount,
            string[] memory _labels,
            uint256[] memory _totals,
            ,
            uint256 _totalPool
        ) = market.getMarketInfo();

        assertEq(_creator, address(this));
        assertEq(_marketId, 0);
        assertEq(_question, "Who wins the match?");
        assertEq(uint8(_status), uint8(PredictionMarket.Status.Active));
        assertEq(_optionCount, 3);
        assertEq(_labels.length, 3);
        assertEq(_totals[0], 50 * ONE_USDC);
        assertEq(_totals[1], 30 * ONE_USDC);
        assertEq(_totalPool, 80 * ONE_USDC);
    }

    function test_getUserPosition() public {
        (, address marketAddr) = _createMarket2Options();
        _approveAndBuy(alice, marketAddr, 0, 100 * ONE_USDC);
        _approveAndBuy(alice, marketAddr, 1, 50 * ONE_USDC);

        PredictionMarket market = PredictionMarket(marketAddr);
        (uint256[] memory userShares, bool claimed) = market.getUserPosition(alice);

        assertEq(userShares[0], 100 * ONE_USDC);
        assertEq(userShares[1], 50 * ONE_USDC);
        assertFalse(claimed);
    }

    function test_getOdds_equalWhenEmpty() public {
        (, address marketAddr) = _createMarket2Options();
        PredictionMarket market = PredictionMarket(marketAddr);
        uint256[] memory odds = market.getOdds();
        assertEq(odds[0], 5000);
        assertEq(odds[1], 5000);
    }

    function test_getSettlementInfo() public {
        (uint256 id, address marketAddr) = _createMarket2Options();
        _approveAndBuy(alice, marketAddr, 0, 100 * ONE_USDC);

        vm.warp(block.timestamp + 2 hours);
        factory.requestSettlement(id);
        _settleViaReport(marketAddr, id, 0, 9200);

        PredictionMarket market = PredictionMarket(marketAddr);
        (uint8 winIdx, , uint16 conf, string memory evidence, uint256 sAt) = market.getSettlementInfo();

        assertEq(winIdx, 0);
        assertEq(conf, 9200);
        assertEq(evidence, "evidence-123");
        assertGt(sAt, 0);
    }

    // ================================================================
    //                   FACTORY VIEW FUNCTIONS
    // ================================================================

    function test_factory_getAllMarkets() public {
        _createMarket2Options();
        _createMarket3Options();
        _createMarket4Options();

        address[] memory markets = factory.getAllMarkets();
        assertEq(markets.length, 3);
    }

    function test_factory_getMarketsByCreator() public {
        _createMarket2Options();
        _createMarket3Options();

        address[] memory markets = factory.getMarketsByCreator(address(this));
        assertEq(markets.length, 2);
    }

    function test_factory_getActiveMarkets() public {
        _createMarket2Options();
        (uint256 id2, address addr2) = _createMarket3Options();

        // Cancel one
        PredictionMarket(addr2).cancelMarket();

        address[] memory active = factory.getActiveMarkets();
        assertEq(active.length, 1);
    }

    function test_factory_getPaginated() public {
        _createMarket2Options();
        _createMarket3Options();
        _createMarket4Options();

        (address[] memory page, uint256 total) = factory.getMarketsPaginated(0, 2);
        assertEq(total, 3);
        assertEq(page.length, 2);

        (address[] memory page2,) = factory.getMarketsPaginated(2, 5);
        assertEq(page2.length, 1);
    }
}
