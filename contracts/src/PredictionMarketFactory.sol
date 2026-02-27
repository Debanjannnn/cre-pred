// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {PredictionMarket} from "./PredictionMarket.sol";

/// @title PredictionMarketFactory
/// @notice Factory contract that deploys prediction markets and acts as the CRE event hub.
/// @dev CRE watches the SettlementRequested event emitted by this single factory address.
contract PredictionMarketFactory {
    // ===========================
    // ======== STATE ============
    // ===========================

    address public owner;
    address public usdc;
    address public forwarder;

    uint256 public nextMarketId;

    // All markets
    address[] public allMarkets;
    mapping(uint256 => address) public marketById;
    mapping(address => address[]) public marketsByCreator;
    mapping(address => bool) public isValidMarket;

    // ===========================
    // ======== EVENTS ===========
    // ===========================

    /// @notice CRE trigger event — emitted when settlement is requested
    /// @dev CRE workflow monitors this event on the factory address
    event SettlementRequested(
        uint256 indexed marketId,
        address indexed marketAddress,
        string question,
        string[] options
    );

    event MarketCreated(
        uint256 indexed marketId,
        address indexed marketAddress,
        address indexed creator,
        string question,
        uint256 endTime,
        string[] options
    );

    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);

    // ===========================
    // ======== ERRORS ===========
    // ===========================

    error NotOwner();
    error InvalidQuestion();
    error InvalidEndTime();
    error InvalidOptionsCount();
    error EmptyOptionLabel();
    error DuplicateOptionLabel();
    error MarketNotExpired();
    error MarketNotActive();
    error InvalidMarket();

    // ===========================
    // ======== MODIFIERS ========
    // ===========================

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    // ===========================
    // ======== CONSTRUCTOR ======
    // ===========================

    /// @param _usdc USDC token address
    /// @param _forwarder CRE forwarder address
    constructor(address _usdc, address _forwarder) {
        owner = msg.sender;
        usdc = _usdc;
        forwarder = _forwarder;
    }

    // ===========================
    // ======== FUNCTIONS ========
    // ===========================

    /// @notice Create a new prediction market with 2-4 custom options
    /// @param _question The prediction question
    /// @param _endTime Unix timestamp when betting closes
    /// @param _options Array of 2-4 option labels
    function createMarket(
        string memory _question,
        uint256 _endTime,
        string[] memory _options
    ) external returns (uint256 id, address marketAddress) {
        if (bytes(_question).length == 0) revert InvalidQuestion();
        if (_endTime <= block.timestamp) revert InvalidEndTime();
        if (_options.length < 2 || _options.length > 4) revert InvalidOptionsCount();

        // Validate options
        for (uint256 i = 0; i < _options.length; i++) {
            if (bytes(_options[i]).length == 0) revert EmptyOptionLabel();
            for (uint256 j = i + 1; j < _options.length; j++) {
                if (keccak256(bytes(_options[i])) == keccak256(bytes(_options[j]))) {
                    revert DuplicateOptionLabel();
                }
            }
        }

        id = nextMarketId++;

        PredictionMarket newMarket = new PredictionMarket(
            msg.sender,
            id,
            _question,
            _endTime,
            _options,
            usdc,
            forwarder
        );

        marketAddress = address(newMarket);

        allMarkets.push(marketAddress);
        marketById[id] = marketAddress;
        marketsByCreator[msg.sender].push(marketAddress);
        isValidMarket[marketAddress] = true;

        emit MarketCreated(id, marketAddress, msg.sender, _question, _endTime, _options);
    }

    /// @notice Request CRE AI settlement for a market
    /// @dev Validates market is expired and active, sets status, emits CRE trigger event
    /// @param _marketId The market ID to settle
    function requestSettlement(uint256 _marketId) external {
        address marketAddress = marketById[_marketId];
        if (marketAddress == address(0)) revert InvalidMarket();

        PredictionMarket market = PredictionMarket(marketAddress);

        // Market must be past end time
        if (block.timestamp < market.endTime()) revert MarketNotExpired();

        // Set market status to SettlementRequested
        market.setSettlementRequested();

        // Emit CRE trigger event — workflow picks this up
        string[] memory labels = market.getOptionLabels();
        emit SettlementRequested(_marketId, marketAddress, market.question(), labels);
    }

    // ===========================
    // ======== VIEW =============
    // ===========================

    /// @notice Get total number of markets
    function getTotalMarkets() external view returns (uint256) {
        return allMarkets.length;
    }

    /// @notice Get all market addresses
    function getAllMarkets() external view returns (address[] memory) {
        return allMarkets;
    }

    /// @notice Get markets created by a specific address
    function getMarketsByCreator(address creator) external view returns (address[] memory) {
        return marketsByCreator[creator];
    }

    /// @notice Get paginated markets
    function getMarketsPaginated(uint256 offset, uint256 limit)
        external
        view
        returns (address[] memory markets, uint256 total)
    {
        total = allMarkets.length;
        if (offset >= total) {
            return (new address[](0), total);
        }

        uint256 end = offset + limit;
        if (end > total) end = total;

        uint256 resultLength = end - offset;
        markets = new address[](resultLength);

        for (uint256 i = 0; i < resultLength; i++) {
            markets[i] = allMarkets[offset + i];
        }
    }

    /// @notice Get active markets (status == Active)
    function getActiveMarkets() external view returns (address[] memory) {
        uint256 activeCount = 0;
        for (uint256 i = 0; i < allMarkets.length; i++) {
            PredictionMarket m = PredictionMarket(allMarkets[i]);
            if (m.marketStatus() == PredictionMarket.Status.Active) {
                activeCount++;
            }
        }

        address[] memory result = new address[](activeCount);
        uint256 idx = 0;
        for (uint256 i = 0; i < allMarkets.length; i++) {
            PredictionMarket m = PredictionMarket(allMarkets[i]);
            if (m.marketStatus() == PredictionMarket.Status.Active) {
                result[idx++] = allMarkets[i];
            }
        }

        return result;
    }

    // ===========================
    // ======== ADMIN ============
    // ===========================

    function transferOwnership(address newOwner) external onlyOwner {
        if (newOwner == address(0)) revert NotOwner();
        address oldOwner = owner;
        owner = newOwner;
        emit OwnershipTransferred(oldOwner, newOwner);
    }
}
