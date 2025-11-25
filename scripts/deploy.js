require('dotenv').config();
const { ethers } = require("hardhat");

async function main() {
  const [deployer] = await ethers.getSigners();

  console.log("Deploying contracts with the account:", deployer.address);
  console.log("Account balance:", ethers.formatEther(await deployer.provider.getBalance(deployer.address)));

  // Deploy SimpleNFT first
  console.log("\n--- Deploying SimpleNFT ---");
  const SimpleNFT = await ethers.getContractFactory("SimpleNFT");
  const simpleNFT = await SimpleNFT.deploy();
  await simpleNFT.waitForDeployment();

  const nftAddress = await simpleNFT.getAddress();
  console.log("SimpleNFT deployed to:", nftAddress);

  // Deploy VaultManager with NFT address and USDC asset
  console.log("\n--- Deploying VaultManager ---");
  const usdcAddress = process.env.USDC_ADDRESS;
  if (!usdcAddress) {
    throw new Error("USDC_ADDRESS not set in .env");
  }
  const VaultManager = await ethers.getContractFactory("VaultManager");
  const vaultManager = await VaultManager.deploy(nftAddress, usdcAddress);
  await vaultManager.waitForDeployment();

  const vaultAddress = await vaultManager.getAddress();
  console.log("VaultManager deployed to:", vaultAddress);

  // Mint a test NFT to the deployer
  console.log("\n--- Setting up test data ---");
  const mintTx = await simpleNFT.mint(deployer.address);
  await mintTx.wait();
  console.log("Minted NFT #1 to:", deployer.address);

  // Create a test position with 1 USDC of debt (USDC has 6 decimals)
  const usdcDebt = ethers.parseUnits("1", 6);
  const createPositionTx = await vaultManager.createPosition(1, usdcDebt);
  await createPositionTx.wait();
  console.log("Created position for NFT #1 with debt:", ethers.formatUnits(usdcDebt, 6), "USDC");

  // Get current nonce
  const nonce = await vaultManager.getNonce(deployer.address);
  console.log("Current nonce for deployer:", nonce.toString());

  console.log("\n=== Deployment Summary ===");
  console.log("SimpleNFT:", nftAddress);
  console.log("VaultManager:", vaultAddress);
  console.log("Test NFT ID: 1");
  console.log("Test Position Debt: 1 USDC");
  console.log("Deployer:", deployer.address);

  // Save deployment info to file
  const deploymentInfo = {
    network: await ethers.provider.getNetwork(),
    deployer: deployer.address,
    contracts: {
      SimpleNFT: nftAddress,
      VaultManager: vaultAddress,
      USDC: usdcAddress
    },
    testData: {
      nftId: 1,
      debt: "1",
      owner: deployer.address,
      nonce: nonce.toString()
    }
  };

  const fs = require('fs');
  fs.writeFileSync('deployment.json', JSON.stringify(deploymentInfo, null, 2));
  console.log("\nDeployment info saved to deployment.json");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });