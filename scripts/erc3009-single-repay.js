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

  console.log("\n=== ERC-3009 SINGLE SIGNATURE Gasless Repay Demo ===");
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

  console.log("\n" + "=".repeat(80));
  console.log("KEY DIFFERENCE: repayWithERC3009Single");
  console.log("User signs ONE comprehensive signature that includes ALL ERC-3009 parameters");
  console.log("This gives the user explicit control over the entire atomic operation");
  console.log("=".repeat(80));

  // Prepare parameters
  const chainId = (await provider.getNetwork()).chainId;
  const now = Math.floor(Date.now() / 1000);
  const amount = ethers.parseUnits("1", 6); // 1 USDC
  const nftId = 1;
  const deadline = now + 3600; // 1 hour from now
  const validAfter = now - 60; // Valid from 1 minute ago
  const validBefore = now + 3600; // Valid for 1 hour
  const transferNonce = '0x' + crypto.randomBytes(32).toString('hex');

  console.log("\n--- Step 1: Owner signs COMPREHENSIVE VaultManager signature (off-chain, no gas) ---");
  console.log("This signature includes BOTH repay details AND ERC-3009 parameters:");

  // Get current nonce for the owner
  const currentNonce = await vaultManager.nonces(ownerWallet.address);
  console.log(`Current VaultManager nonce: ${currentNonce.toString()}`);

  // Create EIP-712 signature for repayWithERC3009Single
  const repayDomain = {
    name: "VaultManager",
    version: "1",
    chainId: Number(chainId),
    verifyingContract: deployment.contracts.VaultManager
  };

  const repayTypes = {
    RepayWithERC3009: [
      { name: "nftId", type: "uint256" },
      { name: "amount", type: "uint256" },
      { name: "deadline", type: "uint256" },
      { name: "validAfter", type: "uint256" },
      { name: "validBefore", type: "uint256" },
      { name: "transferNonce", type: "bytes32" },
      { name: "nonce", type: "uint256" }
    ]
  };

  const repayValue = {
    nftId: nftId,
    amount: amount,
    deadline: deadline,
    validAfter: validAfter,
    validBefore: validBefore,
    transferNonce: transferNonce,
    nonce: currentNonce
  };

  console.log(`\n📝 Signing RepayWithERC3009 (COMPREHENSIVE):`);
  console.log(`  ├─ nftId: ${repayValue.nftId}`);
  console.log(`  ├─ amount: ${ethers.formatUnits(repayValue.amount, 6)} USDC`);
  console.log(`  ├─ deadline: ${new Date(deadline * 1000).toISOString()}`);
  console.log(`  ├─ validAfter: ${new Date(validAfter * 1000).toISOString()} ⭐ ERC-3009 param`);
  console.log(`  ├─ validBefore: ${new Date(validBefore * 1000).toISOString()} ⭐ ERC-3009 param`);
  console.log(`  ├─ transferNonce: ${transferNonce} ⭐ ERC-3009 param`);
  console.log(`  └─ nonce: ${repayValue.nonce}`);

  const repaySignature = await ownerWallet.signTypedData(repayDomain, repayTypes, repayValue);
  const repaySig = ethers.Signature.from(repaySignature);

  console.log(`\n✅ Comprehensive signature created (owner paid no gas):`);
  console.log(`  v: ${repaySig.v}`);
  console.log(`  r: ${repaySig.r}`);
  console.log(`  s: ${repaySig.s}`);

  console.log("\n--- Step 2: Owner signs ERC-3009 TransferWithAuthorization (off-chain, no gas) ---");
  console.log("Note: These parameters MUST match what was signed in Step 1!");

  // Get USDC domain parameters
  const usdcName = await usdc.name();
  const usdcVersion = await usdc.version();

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

  const value = {
    from: ownerWallet.address,
    to: deployment.contracts.VaultManager,
    value: amount,
    validAfter: validAfter,
    validBefore: validBefore,
    nonce: transferNonce
  };

  console.log(`\n📝 Signing TransferWithAuthorization:`);
  console.log(`  ├─ from: ${value.from}`);
  console.log(`  ├─ to: ${value.to}`);
  console.log(`  ├─ value: ${ethers.formatUnits(value.value, 6)} USDC`);
  console.log(`  ├─ validAfter: ${new Date(value.validAfter * 1000).toISOString()} ✓ Matches Step 1`);
  console.log(`  ├─ validBefore: ${new Date(value.validBefore * 1000).toISOString()} ✓ Matches Step 1`);
  console.log(`  └─ nonce: ${value.nonce} ✓ Matches Step 1`);

  const signature = await ownerWallet.signTypedData(domain, types, value);
  const sig = ethers.Signature.from(signature);

  console.log(`\n✅ ERC-3009 signature created (owner paid no gas):`);
  console.log(`  v: ${sig.v}`);
  console.log(`  r: ${sig.r}`);
  console.log(`  s: ${sig.s}`);

  console.log("\n--- Step 3: Relayer calls repayWithERC3009Single (atomic, relayer pays gas) ---");
  console.log("⚠️  SECURITY: If relayer tries to change ANY parameter, BOTH signatures fail!");
  console.log("The VaultManager signature explicitly covers all ERC-3009 parameters.");

  const vaultManagerConnected = vaultManager.connect(relayerWallet);

  try {
    const repayTx = await vaultManagerConnected.repayWithERC3009Single(
      nftId,
      amount,
      deadline,
      validAfter,
      validBefore,
      transferNonce,
      repaySig.v,
      repaySig.r,
      repaySig.s,
      sig.v,
      sig.r,
      sig.s
    );

    console.log(`\nTransaction sent: ${repayTx.hash}`);
    console.log(`Waiting for confirmation...`);

    await repayTx.wait();

    console.log(`\n✅ Atomic transaction successful!`);

    // Check final balances and debt
    const finalOwnerBalance = await usdc.balanceOf(ownerWallet.address);
    const finalVaultBalance = await usdc.balanceOf(deployment.contracts.VaultManager);
    const finalDebt = await vaultManager.getPosition(1);
    const finalNonce = await vaultManager.nonces(ownerWallet.address);

    console.log(`\n📊 Final state:`);
    console.log(`  ├─ Owner USDC: ${ethers.formatUnits(finalOwnerBalance, 6)} USDC`);
    console.log(`  ├─ Vault USDC: ${ethers.formatUnits(finalVaultBalance, 6)} USDC`);
    console.log(`  ├─ Debt for NFT #1: ${ethers.formatUnits(finalDebt, 6)} USDC`);
    console.log(`  └─ VaultManager nonce: ${finalNonce.toString()}`);

    console.log(`\n${"=".repeat(80)}`);
    console.log(`🎉 Complete gasless flow with SINGLE COMPREHENSIVE SIGNATURE executed!`);
    console.log(`${"=".repeat(80)}`);
    console.log(`   Step 1: Owner signed comprehensive VaultManager authorization (no gas)`);
    console.log(`           ⭐ Included ALL parameters: repay + ERC-3009 details`);
    console.log(`   Step 2: Owner signed ERC-3009 transfer authorization (no gas)`);
    console.log(`           ⭐ Parameters matched Step 1 exactly`);
    console.log(`   Step 3: Relayer executed ATOMIC transaction (paid gas)`);
    console.log(`${"=".repeat(80)}`);
    console.log(`\n✅ Result: Owner paid ZERO gas for the entire flow!`);
    console.log(`✅ Security: User explicitly authorized ALL parameters in VaultManager signature`);
    console.log(`✅ Protection: Relayer cannot modify any parameter without breaking signatures`);

  } catch (error) {
    console.error(`\n❌ Repay failed:`, error.message);
    if (error.data) {
      console.error(`Error data:`, error.data);
    }
    
    // Try to get more detailed error info
    console.error(`\nFull error:`, error);
    
    // Check if it's a contract revert
    if (error.error) {
      console.error(`Contract error:`, error.error);
    }
    
    // Try to decode the error
    try {
      const errorData = error.data || error.error?.data?.data;
      if (errorData) {
        console.error(`\nAttempting to decode error data: ${errorData}`);
      }
    } catch (e) {
      console.error(`Could not decode error:`, e.message);
    }
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
