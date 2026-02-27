// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {ReceiverTemplate} from "./interfaces/ReceiverTemplate.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/// @title PredictionMarket
/// @notice Multi-option prediction market with USDC collateral and CRE-powered AI settlement.
/// @dev Merges Chomp-Market multi-option logic with CRE ReceiverTemplate for Gemini AI settlement.
contract PredictionMarket is ReceiverTemplate {
    using SafeERC20 for IERC20;

    // ===========================
    // ======== ENUMS ============
    // ===========================

    enum Status { Active, SettlementRequested, Settled, NeedsManual, Cancelled }

    // ===========================
    // ======== EVENTS ===========
    // ===========================

    event SharesBought(address indexed buyer, uint8 optionIndex, uint256 amount);
    event SharesSold(address indexed seller, uint8 optionIndex, uint256 sharesAmount, uint256 payout);
    event MarketSettled(uint8 winningOptionIndex, uint16 confidenceBps, string responseId);
    event MarketSettledManually(uint8[] winnerIndices);
    event MarketCancelled(address indexed cancelledBy);
    event Claimed(address indexed user, uint256 payout);
    event Refunded(address indexed user, uint256 amount);

    // ===========================
    // ======== ERRORS ===========
    // ===========================

    error MarketNotActive();
    error MarketEnded();
    error MarketStillOpen();
    error InvalidOption();
    error InvalidAmount();
    error InsufficientShares();
    error InsufficientLiquidity();
    error NotCreator();
    error NotSettled();
    error NotCancelled();
    error AlreadyClaimed();
    error NothingToClaim();
    error NothingToRefund();
    error StatusNotActive(Status current);
    error SettlementNotRequested(Status current);
    error ManualSettlementNotAllowed(Status current);
    error InvalidOptionsCount();
    error NoWinnersSpecified();
    error TooManyWinners();
    error DuplicateWinner();
    error ReentrancyGuard();

    // ===========================
    // ======== STATE ============
    // ===========================

    address public creator;
    uint256 public marketId;
    string public question;
    uint256 public endTime;
    uint256 public createdAt;

    Status public marketStatus;

    // Options (2-4)
    uint8 public optionCount;
    string[] public optionLabels;

    // Settlement data
    uint8 public winningOptionIndex;     // Single winner from CRE (255 = inconclusive)
    bool[] public winningOptions;        // Multi-winner support for manual settlement
    bool public hasWinners;
    uint16 public confidenceBps;
    string public evidenceURI;
    uint256 public settledAt;

    // Shares per option: user => optionIndex => shares
    mapping(address => mapping(uint8 => uint256)) public shares;
    mapping(address => bool) public hasClaimed;

    // Total shares per option
    uint256[] public totalShares;

    // USDC token
    IERC20 public immutable usdc;

    // Reentrancy guard
    bool private locked;

    modifier nonReentrant() {
        if (locked) revert ReentrancyGuard();
        locked = true;
        _;
        locked = false;
    }

    modifier onlyCreator() {
        if (msg.sender != creator) revert NotCreator();
        _;
    }

    modifier onlyActive() {
        if (marketStatus != Status.Active) revert MarketNotActive();
        if (block.timestamp >= endTime) revert MarketEnded();
        _;
    }

    // ===========================
    // ======== CONSTRUCTOR ======
    // ===========================

    /// @param _creator Address of market creator
    /// @param _marketId Unique market ID assigned by factory
    /// @param _question The prediction question
    /// @param _endTime Unix timestamp when betting closes
    /// @param _options Array of 2-4 option labels
    /// @param _usdc USDC token address
    /// @param _forwarder CRE forwarder address
    constructor(
        address _creator,
        uint256 _marketId,
        string memory _question,
        uint256 _endTime,
        string[] memory _options,
        address _usdc,
        address _forwarder
    ) ReceiverTemplate(_forwarder) {
        if (_options.length < 2 || _options.length > 4) revert InvalidOptionsCount();

        creator = _creator;
        marketId = _marketId;
        question = _question;
        endTime = _endTime;
        createdAt = block.timestamp;
        marketStatus = Status.Active;

        optionCount = uint8(_options.length);
        optionLabels = _options;
        totalShares = new uint256[](_options.length);
        winningOptions = new bool[](_options.length);

        usdc = IERC20(_usdc);

        // Transfer ownership to creator so they can configure CRE settings
        transferOwnership(_creator);
    }

    // ===========================
    // ======== TRADING ==========
    // ===========================

    /// @notice Buy shares for a specific option using USDC
    /// @param optionIndex Index of the option (0 to optionCount-1)
    /// @param amount USDC amount (6 decimals)
    function buyShares(uint8 optionIndex, uint256 amount) external onlyActive nonReentrant {
        if (optionIndex >= optionCount) revert InvalidOption();
        if (amount == 0) revert InvalidAmount();

        usdc.safeTransferFrom(msg.sender, address(this), amount);

        shares[msg.sender][optionIndex] += amount;
        totalShares[optionIndex] += amount;

        emit SharesBought(msg.sender, optionIndex, amount);
    }

    /// @notice Sell shares for a specific option, receive proportional USDC
    /// @param optionIndex Index of the option (0 to optionCount-1)
    /// @param sharesAmount Amount of shares to sell
    function sellShares(uint8 optionIndex, uint256 sharesAmount) external onlyActive nonReentrant {
        if (optionIndex >= optionCount) revert InvalidOption();
        if (sharesAmount == 0) revert InvalidAmount();
        if (shares[msg.sender][optionIndex] < sharesAmount) revert InsufficientShares();

        uint256 totalPool = getTotalPool();
        if (totalPool == 0) revert InsufficientLiquidity();

        // Payout proportional to option's share of pool
        uint256 payout = (sharesAmount * totalShares[optionIndex]) / totalPool;

        if (usdc.balanceOf(address(this)) < payout) revert InsufficientLiquidity();

        shares[msg.sender][optionIndex] -= sharesAmount;
        totalShares[optionIndex] -= sharesAmount;

        usdc.safeTransfer(msg.sender, payout);

        emit SharesSold(msg.sender, optionIndex, sharesAmount, payout);
    }

    // ===========================
    // ======== SETTLEMENT =======
    // ===========================

    /// @notice Set status to SettlementRequested (called by factory)
    function setSettlementRequested() external {
        if (marketStatus != Status.Active) revert StatusNotActive(marketStatus);
        marketStatus = Status.SettlementRequested;
    }

    /// @notice CRE callback — processes AI settlement report
    /// @dev Decodes: (uint256 marketId, uint8 winningOptionIndex, uint16 confidenceBps, string responseId)
    ///      winningOptionIndex 255 = INCONCLUSIVE → NeedsManual
    function _processReport(bytes calldata report) internal override {
        (uint256 _marketId, uint8 _winningOption, uint16 _confidence, string memory _responseId) =
            abi.decode(report, (uint256, uint8, uint16, string));

        if (marketStatus != Status.SettlementRequested) revert SettlementNotRequested(marketStatus);

        confidenceBps = _confidence;
        evidenceURI = _responseId;
        settledAt = block.timestamp;

        if (_winningOption == 255) {
            // INCONCLUSIVE — needs manual settlement
            winningOptionIndex = 255;
            marketStatus = Status.NeedsManual;
        } else {
            winningOptionIndex = _winningOption;
            winningOptions[_winningOption] = true;
            hasWinners = true;
            marketStatus = Status.Settled;
        }

        emit MarketSettled(_winningOption, _confidence, _responseId);
    }

    /// @notice Creator-only manual settlement when CRE result is inconclusive
    /// @param winnerIndices Array of winning option indices
    function settleMarketManually(uint8[] calldata winnerIndices) external onlyCreator {
        if (marketStatus != Status.NeedsManual) revert ManualSettlementNotAllowed(marketStatus);
        if (winnerIndices.length == 0) revert NoWinnersSpecified();
        if (winnerIndices.length > optionCount) revert TooManyWinners();

        for (uint256 i = 0; i < winnerIndices.length; i++) {
            uint8 idx = winnerIndices[i];
            if (idx >= optionCount) revert InvalidOption();
            if (winningOptions[idx]) revert DuplicateWinner();
            winningOptions[idx] = true;
        }

        hasWinners = true;
        settledAt = block.timestamp;
        marketStatus = Status.Settled;

        emit MarketSettledManually(winnerIndices);
    }

    /// @notice Cancel market (creator-only, only while active)
    function cancelMarket() external onlyCreator {
        if (marketStatus != Status.Active) revert MarketNotActive();
        marketStatus = Status.Cancelled;
        emit MarketCancelled(msg.sender);
    }

    // ===========================
    // ======== CLAIMS ===========
    // ===========================

    /// @notice Claim winnings after settlement (USDC)
    function claimWinnings() external nonReentrant {
        if (marketStatus != Status.Settled) revert NotSettled();
        if (hasClaimed[msg.sender]) revert AlreadyClaimed();

        uint256 userWinningShares = 0;
        uint256 totalWinningShares = 0;

        for (uint8 i = 0; i < optionCount; i++) {
            if (winningOptions[i]) {
                userWinningShares += shares[msg.sender][i];
                totalWinningShares += totalShares[i];
            }
        }

        if (userWinningShares == 0) revert NothingToClaim();

        uint256 totalPool = getTotalPool();
        uint256 payout = (userWinningShares * totalPool) / totalWinningShares;

        hasClaimed[msg.sender] = true;
        for (uint8 i = 0; i < optionCount; i++) {
            shares[msg.sender][i] = 0;
        }

        usdc.safeTransfer(msg.sender, payout);
        emit Claimed(msg.sender, payout);
    }

    /// @notice Claim refund if market is cancelled (USDC)
    function claimRefund() external nonReentrant {
        if (marketStatus != Status.Cancelled) revert NotCancelled();

        uint256 refundAmount = 0;
        for (uint8 i = 0; i < optionCount; i++) {
            refundAmount += shares[msg.sender][i];
            shares[msg.sender][i] = 0;
        }

        if (refundAmount == 0) revert NothingToRefund();

        usdc.safeTransfer(msg.sender, refundAmount);
        emit Refunded(msg.sender, refundAmount);
    }

    // ===========================
    // ======== VIEW =============
    // ===========================

    /// @notice Get complete market information
    function getMarketInfo() external view returns (
        address _creator,
        uint256 _marketId,
        string memory _question,
        uint256 _endTime,
        uint256 _createdAt,
        Status _status,
        uint8 _optionCount,
        string[] memory _optionLabels,
        uint256[] memory _totalShares,
        bool[] memory _winningOptions,
        uint256 _totalPool
    ) {
        return (
            creator,
            marketId,
            question,
            endTime,
            createdAt,
            marketStatus,
            optionCount,
            optionLabels,
            totalShares,
            winningOptions,
            getTotalPool()
        );
    }

    /// @notice Get user's position in the market
    function getUserPosition(address user) external view returns (
        uint256[] memory _shares,
        bool _hasClaimed
    ) {
        uint256[] memory userShares = new uint256[](optionCount);
        for (uint8 i = 0; i < optionCount; i++) {
            userShares[i] = shares[user][i];
        }
        return (userShares, hasClaimed[user]);
    }

    /// @notice Get total pool across all options
    function getTotalPool() public view returns (uint256) {
        uint256 total = 0;
        for (uint8 i = 0; i < optionCount; i++) {
            total += totalShares[i];
        }
        return total;
    }

    /// @notice Get odds for all options (basis points, 10000 = 100%)
    function getOdds() external view returns (uint256[] memory) {
        uint256 totalPool = getTotalPool();
        uint256[] memory odds = new uint256[](optionCount);

        if (totalPool == 0) {
            uint256 equalOdds = 10000 / optionCount;
            for (uint8 i = 0; i < optionCount; i++) {
                odds[i] = equalOdds;
            }
        } else {
            for (uint8 i = 0; i < optionCount; i++) {
                odds[i] = (totalShares[i] * 10000) / totalPool;
            }
        }

        return odds;
    }

    /// @notice Get settlement info
    function getSettlementInfo() external view returns (
        uint8 _winningOptionIndex,
        bool[] memory _winningOptions,
        uint16 _confidenceBps,
        string memory _evidenceURI,
        uint256 _settledAt
    ) {
        return (winningOptionIndex, winningOptions, confidenceBps, evidenceURI, settledAt);
    }

    /// @notice Get all option labels
    function getOptionLabels() external view returns (string[] memory) {
        return optionLabels;
    }

    /// @notice Get total shares for all options
    function getTotalShares() external view returns (uint256[] memory) {
        return totalShares;
    }

    /// @notice Check if market is open for betting
    function isOpenForBetting() external view returns (bool) {
        return marketStatus == Status.Active && block.timestamp < endTime;
    }

    /// @notice Get time remaining until market ends
    function getTimeRemaining() external view returns (uint256) {
        if (block.timestamp >= endTime) return 0;
        return endTime - block.timestamp;
    }

    /// @notice Get option price (basis points)
    function getOptionPrice(uint8 optionIndex) external view returns (uint256) {
        if (optionIndex >= optionCount) revert InvalidOption();
        uint256 totalPool = getTotalPool();
        if (totalPool == 0) return 10000 / optionCount;
        return (totalShares[optionIndex] * 10000) / totalPool;
    }

    /// @notice Calculate sell payout
    function calculateSellPayout(uint8 optionIndex, uint256 sharesAmount) external view returns (uint256) {
        if (optionIndex >= optionCount) return 0;
        uint256 totalPool = getTotalPool();
        if (totalPool == 0) return 0;
        return (sharesAmount * totalShares[optionIndex]) / totalPool;
    }

    /// @notice Get user's shares for a specific option
    function getUserShares(address user, uint8 optionIndex) external view returns (uint256) {
        if (optionIndex >= optionCount) return 0;
        return shares[user][optionIndex];
    }
}
