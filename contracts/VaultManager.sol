    // SPDX-License-Identifier: MIT
    pragma solidity ^0.8.0;

    import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
    import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
    import "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
    import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

    interface IERC721 {
        function ownerOf(uint256 tokenId) external view returns (address owner);
    }

    interface IERC3009 {
        function transferWithAuthorization(
            address from,
            address to,
            uint256 value,
            uint256 validAfter,
            uint256 validBefore,
            bytes32 nonce,
            uint8 v,
            bytes32 r,
            bytes32 s
        ) external;
    }

    contract VaultManager is ReentrancyGuard, EIP712 {
        using ECDSA for bytes32;

        IERC721 public immutable POSITION_NFT;
        IERC20 public immutable ASSET;

        mapping(address => uint256) public nonces;
        mapping(uint256 => uint256) public positions; // nftId => debt amount

        bytes32 private constant REPAY_POSITION_TYPEHASH = keccak256(
            "RepayPosition(uint256 nftId,uint256 amount,uint256 nonce,uint256 deadline)"
        );

        bytes32 private constant REPAY_WITH_ERC3009_TYPEHASH = keccak256(
            "RepayWithERC3009(uint256 nftId,uint256 amount,uint256 deadline,uint256 validAfter,uint256 validBefore,bytes32 transferNonce,uint256 nonce)"
        );

        event Repay(uint256 indexed nftId, uint256 amount, address owner);
        event RepayWithSig(uint256 indexed nftId, uint256 amount, address owner, address relayer);

        error OnlyOwner();
        error InvalidSignature();
        error ExpiredDeadline();
        error InsufficientDebt();

        constructor(address positionNft, address asset) EIP712("VaultManager", "1") {
            POSITION_NFT = IERC721(positionNft);
            ASSET = IERC20(asset);
        }

        function repay(uint256 nftId_, uint256 amount_) external nonReentrant {
            address owner = POSITION_NFT.ownerOf(nftId_);
            if (owner != msg.sender) revert OnlyOwner();
            _repay(nftId_, amount_, owner);
        }

        function repayWithSig(
            uint256 nftId_,
            uint256 amount_,
            uint256 deadline_,
            uint8 v,
            bytes32 r,
            bytes32 s
        ) external nonReentrant {
            if (block.timestamp > deadline_) revert ExpiredDeadline();

            address owner = POSITION_NFT.ownerOf(nftId_);
            uint256 nonce = nonces[owner];

            bytes32 structHash = keccak256(
                abi.encode(REPAY_POSITION_TYPEHASH, nftId_, amount_, nonce, deadline_)
            );

            bytes32 hash = _hashTypedDataV4(structHash);
            address signer = hash.recover(v, r, s);

            if (signer == address(0) || signer != owner) revert InvalidSignature();

            nonces[owner]++;
            _repay(nftId_, amount_, owner);

            emit RepayWithSig(nftId_, amount_, owner, msg.sender);
        }

        function repayWithERC3009(
            uint256 nftId_,
            uint256 amount_,
            uint256 deadline_,
            uint8 repayV,
            bytes32 repayR,
            bytes32 repayS,
            // ERC-3009 transfer parameters
            uint256 validAfter_,
            uint256 validBefore_,
            bytes32 transferNonce_,
            uint8 transferV,
            bytes32 transferR,
            bytes32 transferS
        ) external nonReentrant {
            if (block.timestamp > deadline_) revert ExpiredDeadline();

            address owner = POSITION_NFT.ownerOf(nftId_);

            // Execute ERC-3009 transferWithAuthorization
            // This atomically transfers tokens from owner to this contract
            // If this call succeeds, we're guaranteed the transfer happened
            // If it fails, the entire transaction reverts
            IERC3009(address(ASSET)).transferWithAuthorization(
                owner,                  // from
                address(this),          // to
                amount_,                // value
                validAfter_,
                validBefore_,
                transferNonce_,
                transferV,
                transferR,
                transferS
            );

            // Now verify the repay signature and reduce debt
            uint256 nonce = nonces[owner];

            bytes32 structHash = keccak256(
                abi.encode(REPAY_POSITION_TYPEHASH, nftId_, amount_, nonce, deadline_)
            );

            bytes32 hash = _hashTypedDataV4(structHash);
            address signer = hash.recover(repayV, repayR, repayS);

            if (signer == address(0) || signer != owner) revert InvalidSignature();

            nonces[owner]++;
            
            if (positions[nftId_] < amount_) revert InsufficientDebt();
            positions[nftId_] -= amount_;

            emit RepayWithSig(nftId_, amount_, owner, msg.sender);
        }

        function repayWithERC3009Single(
            uint256 nftId_,
            uint256 amount_,
            uint256 deadline_,
            uint256 validAfter_,
            uint256 validBefore_,
            bytes32 transferNonce_,
            uint8 v,
            bytes32 r,
            bytes32 s,
            uint8 transferV,
            bytes32 transferR,
            bytes32 transferS
        ) external nonReentrant {
            if (block.timestamp > deadline_) revert ExpiredDeadline();

            address owner = POSITION_NFT.ownerOf(nftId_);
            uint256 nonce = nonces[owner];

            // Verify owner signed ALL parameters in one EIP-712 signature
            bytes32 structHash = keccak256(
                abi.encode(
                    REPAY_WITH_ERC3009_TYPEHASH,
                    nftId_,
                    amount_,
                    deadline_,
                    validAfter_,
                    validBefore_,
                    transferNonce_,
                    nonce
                )
            );

            bytes32 hash = _hashTypedDataV4(structHash);
            address signer = hash.recover(v, r, s);

            if (signer == address(0) || signer != owner) revert InvalidSignature();

            // Execute ERC-3009 transfer
            IERC3009(address(ASSET)).transferWithAuthorization(
                owner,
                address(this),
                amount_,
                validAfter_,
                validBefore_,
                transferNonce_,
                transferV,
                transferR,
                transferS
            );

            // Update state
            nonces[owner]++;
            if (positions[nftId_] < amount_) revert InsufficientDebt();
            positions[nftId_] -= amount_;

            emit RepayWithSig(nftId_, amount_, owner, msg.sender);
        }

        function repayWithSigNoTransfer(
            uint256 nftId_,
            uint256 amount_,
            uint256 deadline_,
            uint8 v,
            bytes32 r,
            bytes32 s
        ) external nonReentrant {
            if (block.timestamp > deadline_) revert ExpiredDeadline();

            address owner = POSITION_NFT.ownerOf(nftId_);
            uint256 nonce = nonces[owner];

            bytes32 structHash = keccak256(
                abi.encode(REPAY_POSITION_TYPEHASH, nftId_, amount_, nonce, deadline_)
            );

            bytes32 hash = _hashTypedDataV4(structHash);
            address signer = hash.recover(v, r, s);

            if (signer == address(0) || signer != owner) revert InvalidSignature();

            nonces[owner]++;
            _repayNoTransfer(nftId_, amount_);

            emit RepayWithSig(nftId_, amount_, owner, msg.sender);
        }

        function _repay(uint256 nftId_, uint256 amount_, address owner_) internal {
            if (positions[nftId_] < amount_) revert InsufficientDebt();

            // Transfer ERC20 tokens from the payer to this contract.
            // The owner must have approved this contract to spend at least amount_.
            ASSET.transferFrom(owner_, address(this), amount_);

            positions[nftId_] -= amount_;

            emit Repay(nftId_, amount_, owner_);
        }

        function _repayNoTransfer(uint256 nftId_, uint256 amount_) internal {
            if (positions[nftId_] < amount_) revert InsufficientDebt();

            // Note: This function assumes tokens are already in the contract
            // For secure atomic execution, use repayWithERC3009 instead
            positions[nftId_] -= amount_;

            emit Repay(nftId_, amount_, POSITION_NFT.ownerOf(nftId_));
        }

        function createPosition(uint256 nftId_, uint256 debtAmount_) external {
            address owner = POSITION_NFT.ownerOf(nftId_);
            if (owner != msg.sender) revert OnlyOwner();

            positions[nftId_] = debtAmount_;
        }

        function getPosition(uint256 nftId_) external view returns (uint256) {
            return positions[nftId_];
        }

        function getNonce(address owner_) external view returns (uint256) {
            return nonces[owner_];
        }
    }