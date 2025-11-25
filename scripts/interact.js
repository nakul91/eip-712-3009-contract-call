require('dotenv').config();
const { ethers } = require("hardhat");
const fs = require('fs');

const usdcAbi = [
  "function approve(address spender, uint256 amount) external returns (bool)"
];

async function main() {
  // Load deployment info
  if (!fs.existsSync('deployment.json')) {
    console.log("Please run deployment script first!");
    return;
  }

  const deployment = JSON.parse(fs.readFileSync('deployment.json', 'utf8'));
  console.log("Loaded deployment info:", deployment);

  const provider = ethers.provider;

  const ownerPrivateKey = process.env.OWNER_PRIVATE_KEY;
  const relayerPrivateKey = process.env.RELAYER_PRIVATE_KEY;

  if (!ownerPrivateKey || !relayerPrivateKey) {
    throw new Error("OWNER_PRIVATE_KEY and RELAYER_PRIVATE_KEY must be set in .env");
  }

  const ownerWallet = new ethers.Wallet(ownerPrivateKey, provider);
  const relayerWallet = new ethers.Wallet(relayerPrivateKey, provider);

  const vaultManager = await ethers.getContractAt("VaultManager", deployment.contracts.VaultManager, relayerWallet);
  const simpleNFT = await ethers.getContractAt("SimpleNFT", deployment.contracts.SimpleNFT);
  const usdc = new ethers.Contract(deployment.contracts.USDC, usdcAbi, ownerWallet);
  const vaultAddress = vaultManager.target;

  console.log("\n=== Contract Interaction Demo ===");

  // Check current position (USDC has 6 decimals)
  const currentDebt = await vaultManager.getPosition(1);
  console.log("Current debt for NFT #1:", ethers.formatUnits(currentDebt, 6), "USDC");

  // Check current nonce
  const currentNonce = await vaultManager.getNonce(ownerWallet.address);
  console.log("Current nonce for owner:", currentNonce.toString());

  // Check NFT ownership
  const owner = await simpleNFT.ownerOf(1);
  console.log("NFT #1 owner:", owner);

  console.log("\n--- EIP-712 Signature Demo (Single USDC Repay) ---");

  // EIP-712 domain
  const domain = {
    name: "VaultManager",
    version: "1",
    chainId: (await ethers.provider.getNetwork()).chainId,
    verifyingContract: deployment.contracts.VaultManager
  };

  // EIP-712 types
  const types = {
    RepayPosition: [
      { name: "nftId", type: "uint256" },
      { name: "amount", type: "uint256" },
      { name: "nonce", type: "uint256" },
      { name: "deadline", type: "uint256" }
    ]
  };

  // Create signature
  const nftId = 1;
  const amount = ethers.parseUnits("1", 6); // 1 USDC
  const nonce = await vaultManager.getNonce(ownerWallet.address);
  const deadline = Math.floor(Date.now() / 1000) + 3600; // 1 hour

  const value = {
    nftId: nftId,
    amount: amount,
    nonce: nonce,
    deadline: deadline
  };

  console.log("Approving and signing data:", {
    nftId: value.nftId.toString(),
    amount: ethers.formatUnits(value.amount, 6),
    nonce: value.nonce.toString(),
    deadline: new Date(value.deadline * 1000).toISOString()
  });

  const approveTx = await usdc.approve(vaultAddress, amount);
  await approveTx.wait();

  const signature = await ownerWallet.signTypedData(domain, types, value);
  const sig = ethers.Signature.from(signature);

  console.log("Signature:", signature);
  console.log("v:", sig.v, "r:", sig.r, "s:", sig.s);

  // Call repayWithSig
  try {
    const tx = await vaultManager.repayWithSig(
      nftId,
      amount,
      deadline,
      sig.v,
      sig.r,
      sig.s
    );
    await tx.wait();
    console.log("Signature-based repay successful!");

    const finalDebt = await vaultManager.getPosition(1);
    console.log("Final debt:", ethers.formatEther(finalDebt), "ETH");

    const finalNonce = await vaultManager.getNonce(signer.address);
    console.log("Final nonce:", finalNonce.toString());
  } catch (error) {
    console.log("Signature repay failed:", error.message);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });