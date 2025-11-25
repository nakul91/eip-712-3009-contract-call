require('dotenv').config();
const { ethers } = require("hardhat");
const fs = require('fs');
const crypto = require('crypto');

// ERC-3009 transferWithAuthorization ABI
const USDC_ABI = [
  "function transferWithAuthorization(address from, address to, uint256 value, uint256 validAfter, uint256 validBefore, bytes32 nonce, uint8 v, bytes32 r, bytes32 s) external",
  "function name() external view returns (string)",
  "function version() external view returns (string)",
  "function balanceOf(address account) external view returns (uint256)",
  "function authorizationState(address authorizer, bytes32 nonce) external view returns (bool)"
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

  const vaultManager = await ethers.getContractAt("VaultManager", deployment.contracts.VaultManager);
  const usdc = new ethers.Contract(deployment.contracts.USDC, USDC_ABI, relayerWallet);

  console.log("\n=== ERC-3009 Gasless Repay Demo ===");
  console.log(`Owner: ${ownerWallet.address}`);
  console.log(`Relayer: ${relayerWallet.address}`);
  console.log(`VaultManager: ${deployment.contracts.VaultManager}`);
  console.log(`USDC: ${deployment.contracts.USDC}`);

  // Check current debt
  const currentDebt = await vaultManager.getPosition(1);
  console.log(`\nCurrent debt for NFT #1: ${ethers.formatUnits(currentDebt, 6)} USDC`);

  // Check owner's USDC balance
  const ownerBalance = await usdc.balanceOf(ownerWallet.address);
  console.log(`Owner's USDC balance: ${ethers.formatUnits(ownerBalance, 6)} USDC`);

  // Check relayer's ETH balance
  const relayerEthBalance = await provider.getBalance(relayerWallet.address);
  console.log(`Relayer's ETH balance: ${ethers.formatEther(relayerEthBalance)} ETH`);

  console.log("\n--- Step 1: Owner signs ERC-3009 TransferWithAuthorization (off-chain, no gas) ---");

  // Get USDC domain parameters
  const usdcName = await usdc.name();
  const usdcVersion = await usdc.version();
  const chainId = (await provider.getNetwork()).chainId;

  const domain = {
    name: usdcName,
    version: usdcVersion,
    chainId: Number(chainId),
    verifyingContract: deployment.contracts.USDC
  };

  console.log(`USDC Domain: name="${usdcName}", version="${usdcVersion}", chainId=${chainId}`);

  const types = {
    TransferWithAuthorization: [
      { name: 'from', type: 'address' },
      { name: 'to', type: 'address' },
      { name: 'value', type: 'uint256' },
      { name: 'validAfter', type: 'uint256' },
      { name: 'validBefore', type: 'uint256' },
      { name: 'nonce', type: 'bytes32' }
    ]
  };

  const now = Math.floor(Date.now() / 1000);
  const amount = ethers.parseUnits("1", 6); // 1 USDC
  const nonce = '0x' + crypto.randomBytes(32).toString('hex');

  const value = {
    from: ownerWallet.address,
    to: deployment.contracts.VaultManager,
    value: amount,
    validAfter: now - 60,
    validBefore: now + 3600,
    nonce: nonce
  };

  console.log(`\nSigning TransferWithAuthorization:`);
  console.log(`  from: ${value.from}`);
  console.log(`  to: ${value.to}`);
  console.log(`  value: ${ethers.formatUnits(value.value, 6)} USDC`);
  console.log(`  validAfter: ${new Date(value.validAfter * 1000).toISOString()}`);
  console.log(`  validBefore: ${new Date(value.validBefore * 1000).toISOString()}`);
  console.log(`  nonce: ${value.nonce}`);

  const signature = await ownerWallet.signTypedData(domain, types, value);
  const sig = ethers.Signature.from(signature);

  console.log(`\nERC-3009 signature created (owner paid no gas):`);
  console.log(`  v: ${sig.v}`);
  console.log(`  r: ${sig.r}`);
  console.log(`  s: ${sig.s}`);

  console.log("\n--- Step 2: Owner signs repayWithSig (off-chain, no gas) ---");

  const vaultManagerConnected = vaultManager.connect(relayerWallet);
  
  // Get current nonce for the owner
  const currentNonce = await vaultManager.nonces(ownerWallet.address);
  console.log(`Current nonce for owner: ${currentNonce.toString()}`);

  // Create EIP-712 signature for repayWithSig
  const repayDomain = {
    name: "VaultManager",
    version: "1",
    chainId: Number(chainId),
    verifyingContract: deployment.contracts.VaultManager
  };

  const repayTypes = {
    RepayPosition: [
      { name: "nftId", type: "uint256" },
      { name: "amount", type: "uint256" },
      { name: "nonce", type: "uint256" },
      { name: "deadline", type: "uint256" }
    ]
  };

  const deadline = Math.floor(Date.now() / 1000) + 3600;
  const repayValue = {
    nftId: 1,
    amount: amount,
    nonce: currentNonce,
    deadline: deadline
  };

  console.log(`\nSigning RepayPosition:`);
  console.log(`  nftId: ${repayValue.nftId}`);
  console.log(`  amount: ${ethers.formatUnits(repayValue.amount, 6)} USDC`);
  console.log(`  nonce: ${repayValue.nonce}`);
  console.log(`  deadline: ${new Date(deadline * 1000).toISOString()}`);

  const repaySignature = await ownerWallet.signTypedData(repayDomain, repayTypes, repayValue);
  const repaySig = ethers.Signature.from(repaySignature);

  console.log(`\nRepay signature created (owner paid no gas):`);
  console.log(`  v: ${repaySig.v}`);
  console.log(`  r: ${repaySig.r}`);
  console.log(`  s: ${repaySig.s}`);

  console.log("\n--- Step 3: Relayer calls repayWithERC3009 (atomic, relayer pays gas) ---");
  console.log("This atomically executes both ERC-3009 transfer and debt repayment");

  try {
    const repayTx = await vaultManagerConnected.repayWithERC3009(
      repayValue.nftId,
      repayValue.amount,
      repayValue.deadline,
      repaySig.v,
      repaySig.r,
      repaySig.s,
      // ERC-3009 transfer parameters
      value.validAfter,
      value.validBefore,
      value.nonce,
      sig.v,
      sig.r,
      sig.s
    );

    console.log(`Transaction sent: ${repayTx.hash}`);
    console.log(`Waiting for confirmation...`);

    await repayTx.wait();

    console.log(`✅ Atomic transaction successful!`);

    // Check final balances and debt
    const finalOwnerBalance = await usdc.balanceOf(ownerWallet.address);
    const finalVaultBalance = await usdc.balanceOf(deployment.contracts.VaultManager);
    const finalDebt = await vaultManager.getPosition(1);

    console.log(`\nFinal state:`);
    console.log(`  Owner USDC: ${ethers.formatUnits(finalOwnerBalance, 6)} USDC`);
    console.log(`  Vault USDC: ${ethers.formatUnits(finalVaultBalance, 6)} USDC`);
    console.log(`  Debt for NFT #1: ${ethers.formatUnits(finalDebt, 6)} USDC`);

    console.log(`\n🎉 Complete gasless flow executed!`);
    console.log(`   Step 1: Owner signed ERC-3009 transfer authorization (no gas)`);
    console.log(`   Step 2: Owner signed debt repayment authorization (no gas)`);
    console.log(`   Step 3: Relayer executed ATOMIC transaction (paid gas)`);
    console.log(`\n✅ Result: Owner paid ZERO gas for the entire flow!`);
    console.log(`✅ Security: Atomically validated exactly ${ethers.formatUnits(amount, 6)} USDC from ${ownerWallet.address}`);

  } catch (error) {
    console.error(`\n❌ Repay failed:`, error.message);
    if (error.data) {
      console.error(`Error data:`, error.data);
    }
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
