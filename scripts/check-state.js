require('dotenv').config();
const { ethers } = require("hardhat");
const fs = require('fs');

const USDC_ABI = [
  "function balanceOf(address account) external view returns (uint256)"
];

async function main() {
  if (!fs.existsSync('deployment.json')) {
    console.log("Please run deployment script first!");
    return;
  }

  const deployment = JSON.parse(fs.readFileSync('deployment.json', 'utf8'));
  
  const ownerPrivateKey = process.env.OWNER_PRIVATE_KEY;
  if (!ownerPrivateKey) {
    throw new Error("OWNER_PRIVATE_KEY must be set in .env");
  }

  const provider = ethers.provider;
  const ownerWallet = new ethers.Wallet(ownerPrivateKey, provider);

  const vaultManager = await ethers.getContractAt("VaultManager", deployment.contracts.VaultManager);
  const simpleNFT = await ethers.getContractAt("SimpleNFT", deployment.contracts.SimpleNFT);
  const usdc = new ethers.Contract(deployment.contracts.USDC, USDC_ABI, provider);

  console.log("\n=== Current Contract State ===");
  console.log(`Owner: ${ownerWallet.address}`);
  
  // Check NFT ownership
  try {
    const nftOwner = await simpleNFT.ownerOf(1);
    console.log(`\nNFT #1 owner: ${nftOwner}`);
    console.log(`Owner matches: ${nftOwner.toLowerCase() === ownerWallet.address.toLowerCase()}`);
  } catch (error) {
    console.log(`NFT #1 does not exist`);
  }

  // Check position debt
  const debt = await vaultManager.getPosition(1);
  console.log(`\nPosition debt for NFT #1: ${ethers.formatUnits(debt, 6)} USDC`);

  // Check nonce
  const nonce = await vaultManager.getNonce(ownerWallet.address);
  console.log(`VaultManager nonce for owner: ${nonce.toString()}`);

  // Check USDC balance
  const balance = await usdc.balanceOf(ownerWallet.address);
  console.log(`Owner USDC balance: ${ethers.formatUnits(balance, 6)} USDC`);

  // Check vault balance
  const vaultBalance = await usdc.balanceOf(deployment.contracts.VaultManager);
  console.log(`VaultManager USDC balance: ${ethers.formatUnits(vaultBalance, 6)} USDC`);

  console.log("\n=== Summary ===");
  if (debt > 0n && balance > 0n) {
    console.log("✅ Ready to test repayment functions");
  } else if (debt === 0n) {
    console.log("⚠️  No debt to repay - need to create a position first");
  } else if (balance === 0n) {
    console.log("⚠️  Owner has no USDC - need to add balance first");
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
