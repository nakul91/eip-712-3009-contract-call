require('dotenv').config();
const { ethers } = require("hardhat");
const fs = require('fs');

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

  const vaultManager = await ethers.getContractAt("VaultManager", deployment.contracts.VaultManager, ownerWallet);
  const simpleNFT = await ethers.getContractAt("SimpleNFT", deployment.contracts.SimpleNFT, ownerWallet);

  console.log("Setting up test position...");
  console.log(`Owner: ${ownerWallet.address}`);

  // Check if NFT exists
  try {
    const owner = await simpleNFT.ownerOf(1);
    console.log(`NFT #1 owner: ${owner}`);
  } catch (error) {
    console.log("NFT #1 doesn't exist, minting...");
    const mintTx = await simpleNFT.mint(ownerWallet.address);
    await mintTx.wait();
    console.log("Minted NFT #1");
  }

  // Create position with 2 USDC debt
  const debt = ethers.parseUnits("2", 6); // 2 USDC
  const createTx = await vaultManager.createPosition(1, debt);
  await createTx.wait();

  const currentDebt = await vaultManager.getPosition(1);
  console.log(`Position created with debt: ${ethers.formatUnits(currentDebt, 6)} USDC`);

  const nonce = await vaultManager.getNonce(ownerWallet.address);
  console.log(`Current nonce: ${nonce.toString()}`);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
