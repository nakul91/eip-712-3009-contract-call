# VaultManager EIP-712 Demo

A demonstration of EIP-712 signature verification for gasless transactions in a vault management system.

## Quick Start

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Compile contracts:**
   ```bash
   npm run compile
   ```

3. **Start local blockchain:**
   ```bash
   npm run node
   ```

4. **Deploy contracts (in another terminal):**
   ```bash
   npm run deploy:local
   ```

5. **Interact with contracts:**
   ```bash
   npx hardhat run scripts/interact.js --network localhost
   ```

## Features

- **VaultManager Contract**: Accepts both direct and signature-based repayments
- **EIP-712 Signatures**: Off-chain signing for gasless transactions
- **Nonce Management**: Prevents replay attacks
- **Deadline Protection**: Time-bounded signatures

## Contract Functions

### VaultManager

- `repay(uint256 nftId, uint256 amount)` - Direct repayment by position owner
- `repayWithSig(...)` - Signature-based repayment via relayer
- `createPosition(uint256 nftId, uint256 debtAmount)` - Create new position
- `getPosition(uint256 nftId)` - View position debt
- `getNonce(address owner)` - View current nonce

## Deployment

### Local Network
```bash
npm run node           # Start local blockchain
npm run deploy:local   # Deploy to localhost
```

### Sepolia Testnet
1. Copy `.env.example` to `.env`
2. Fill in your private key and RPC URL
3. Run: `npm run deploy:sepolia`

## Files

- `contracts/VaultManager.sol` - Main vault contract with EIP-712 support
- `contracts/SimpleNFT.sol` - Basic NFT for position ownership
- `scripts/deploy.js` - Deployment script
- `scripts/interact.js` - Interaction examples
- `eip712-signer.js` - Signature utilities
- `demo.js` - Standalone demo

## Security Features

- ✅ EIP-712 domain separation
- ✅ Signature deadline validation
- ✅ Nonce-based replay protection
- ✅ Owner verification via NFT
- ✅ Reentrancy protection