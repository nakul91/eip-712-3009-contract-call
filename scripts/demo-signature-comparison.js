require('dotenv').config();
const { ethers } = require("hardhat");
const crypto = require('crypto');

async function main() {
  console.log("\n" + "=".repeat(80));
  console.log("SIGNATURE COMPARISON: repayWithERC3009 vs repayWithERC3009Single");
  console.log("=".repeat(80));

  const ownerPrivateKey = process.env.OWNER_PRIVATE_KEY || ethers.Wallet.createRandom().privateKey;
  const ownerWallet = new ethers.Wallet(ownerPrivateKey);

  console.log(`\nOwner Address: ${ownerWallet.address}`);

  // Common parameters
  const chainId = 84532; // Base Sepolia
  const vaultManagerAddress = "0x66B4A148A0c79Db0F200c17e774302f2d05E734b";
  const nftId = 1;
  const amount = ethers.parseUnits("1", 6); // 1 USDC
  const now = Math.floor(Date.now() / 1000);
  const deadline = now + 3600;
  const validAfter = now - 60;
  const validBefore = now + 3600;
  const transferNonce = '0x' + crypto.randomBytes(32).toString('hex');
  const nonce = 1;

  console.log("\n" + "─".repeat(80));
  console.log("COMMON PARAMETERS");
  console.log("─".repeat(80));
  console.log(`NFT ID: ${nftId}`);
  console.log(`Amount: ${ethers.formatUnits(amount, 6)} USDC`);
  console.log(`Deadline: ${new Date(deadline * 1000).toISOString()}`);
  console.log(`Valid After: ${new Date(validAfter * 1000).toISOString()}`);
  console.log(`Valid Before: ${new Date(validBefore * 1000).toISOString()}`);
  console.log(`Transfer Nonce: ${transferNonce}`);
  console.log(`VaultManager Nonce: ${nonce}`);

  // ========================================================================
  // METHOD 1: repayWithERC3009 - Two separate signatures
  // ========================================================================
  console.log("\n" + "=".repeat(80));
  console.log("METHOD 1: repayWithERC3009");
  console.log("=".repeat(80));

  const domain1 = {
    name: "VaultManager",
    version: "1",
    chainId: chainId,
    verifyingContract: vaultManagerAddress
  };

  const types1 = {
    RepayPosition: [
      { name: "nftId", type: "uint256" },
      { name: "amount", type: "uint256" },
      { name: "nonce", type: "uint256" },
      { name: "deadline", type: "uint256" }
    ]
  };

  const value1 = {
    nftId: nftId,
    amount: amount,
    nonce: nonce,
    deadline: deadline
  };

  console.log("\n📝 SIGNATURE 1: VaultManager RepayPosition");
  console.log("─".repeat(80));
  console.log("What user signs:");
  console.log(`  ✓ nftId: ${value1.nftId}`);
  console.log(`  ✓ amount: ${ethers.formatUnits(value1.amount, 6)} USDC`);
  console.log(`  ✓ nonce: ${value1.nonce}`);
  console.log(`  ✓ deadline: ${new Date(value1.deadline * 1000).toISOString()}`);
  console.log("\n❌ NOT SIGNED in this signature:");
  console.log(`  ✗ validAfter: ${new Date(validAfter * 1000).toISOString()}`);
  console.log(`  ✗ validBefore: ${new Date(validBefore * 1000).toISOString()}`);
  console.log(`  ✗ transferNonce: ${transferNonce}`);

  const signature1 = await ownerWallet.signTypedData(domain1, types1, value1);
  const sig1 = ethers.Signature.from(signature1);

  console.log("\n✅ Signature created:");
  console.log(`  v: ${sig1.v}`);
  console.log(`  r: ${sig1.r}`);
  console.log(`  s: ${sig1.s}`);

  console.log("\n⚠️  SECURITY NOTE:");
  console.log("The relayer provides validAfter, validBefore, and transferNonce");
  console.log("User didn't explicitly sign these in the VaultManager signature");
  console.log("Protection relies on the USDC ERC-3009 signature only");

  // ========================================================================
  // METHOD 2: repayWithERC3009Single - Comprehensive signature
  // ========================================================================
  console.log("\n" + "=".repeat(80));
  console.log("METHOD 2: repayWithERC3009Single");
  console.log("=".repeat(80));

  const domain2 = {
    name: "VaultManager",
    version: "1",
    chainId: chainId,
    verifyingContract: vaultManagerAddress
  };

  const types2 = {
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

  const value2 = {
    nftId: nftId,
    amount: amount,
    deadline: deadline,
    validAfter: validAfter,
    validBefore: validBefore,
    transferNonce: transferNonce,
    nonce: nonce
  };

  console.log("\n📝 SIGNATURE 1: VaultManager RepayWithERC3009 (COMPREHENSIVE)");
  console.log("─".repeat(80));
  console.log("What user signs:");
  console.log(`  ✓ nftId: ${value2.nftId}`);
  console.log(`  ✓ amount: ${ethers.formatUnits(value2.amount, 6)} USDC`);
  console.log(`  ✓ deadline: ${new Date(value2.deadline * 1000).toISOString()}`);
  console.log(`  ✓ validAfter: ${new Date(value2.validAfter * 1000).toISOString()} ⭐ ERC-3009`);
  console.log(`  ✓ validBefore: ${new Date(value2.validBefore * 1000).toISOString()} ⭐ ERC-3009`);
  console.log(`  ✓ transferNonce: ${value2.transferNonce} ⭐ ERC-3009`);
  console.log(`  ✓ nonce: ${value2.nonce}`);

  const signature2 = await ownerWallet.signTypedData(domain2, types2, value2);
  const sig2 = ethers.Signature.from(signature2);

  console.log("\n✅ Comprehensive signature created:");
  console.log(`  v: ${sig2.v}`);
  console.log(`  r: ${sig2.r}`);
  console.log(`  s: ${sig2.s}`);

  console.log("\n✅ SECURITY GUARANTEE:");
  console.log("User explicitly signed ALL ERC-3009 parameters");
  console.log("VaultManager contract will verify these match what relayer provides");
  console.log("Defense in depth: Both VaultManager AND USDC verify the parameters");

  // ========================================================================
  // COMPARISON
  // ========================================================================
  console.log("\n" + "=".repeat(80));
  console.log("COMPARISON");
  console.log("=".repeat(80));

  console.log("\n┌─────────────────────────────────────────────────────────────────┐");
  console.log("│ Parameter Coverage in VaultManager Signature                    │");
  console.log("├─────────────────────────────────────────────────────────────────┤");
  console.log("│ Parameter         │ repayWithERC3009 │ repayWithERC3009Single │");
  console.log("├───────────────────┼──────────────────┼────────────────────────┤");
  console.log("│ nftId             │        ✓         │           ✓            │");
  console.log("│ amount            │        ✓         │           ✓            │");
  console.log("│ deadline          │        ✓         │           ✓            │");
  console.log("│ nonce             │        ✓         │           ✓            │");
  console.log("│ validAfter        │        ✗         │           ✓ ⭐         │");
  console.log("│ validBefore       │        ✗         │           ✓ ⭐         │");
  console.log("│ transferNonce     │        ✗         │           ✓ ⭐         │");
  console.log("└───────────────────┴──────────────────┴────────────────────────┘");

  console.log("\n┌─────────────────────────────────────────────────────────────────┐");
  console.log("│ Security Properties                                             │");
  console.log("├─────────────────────────────────────────────────────────────────┤");
  console.log("│ Property                    │ Method 1 │ Method 2              │");
  console.log("├─────────────────────────────┼──────────┼───────────────────────┤");
  console.log("│ User explicitly authorizes  │    ✗     │          ✓            │");
  console.log("│ ERC-3009 timing             │          │                       │");
  console.log("├─────────────────────────────┼──────────┼───────────────────────┤");
  console.log("│ VaultManager verifies       │    ✗     │          ✓            │");
  console.log("│ ERC-3009 parameters         │          │                       │");
  console.log("├─────────────────────────────┼──────────┼───────────────────────┤");
  console.log("│ Defense in depth            │  Single  │        Double         │");
  console.log("│                             │  (USDC)  │  (VaultMgr + USDC)    │");
  console.log("├─────────────────────────────┼──────────┼───────────────────────┤");
  console.log("│ Relayer can substitute      │    ✗     │          ✗            │");
  console.log("│ parameters (both protected) │ (USDC)   │  (VaultMgr + USDC)    │");
  console.log("└─────────────────────────────┴──────────┴───────────────────────┘");

  console.log("\n" + "=".repeat(80));
  console.log("CONCLUSION");
  console.log("=".repeat(80));
  console.log("\n✅ repayWithERC3009Single provides STRONGER security guarantees:");
  console.log("   • User explicitly signs ALL parameters in VaultManager signature");
  console.log("   • Contract verifies ALL parameters before execution");
  console.log("   • Two layers of protection (VaultManager + USDC)");
  console.log("   • Clear user intent - everything in one comprehensive signature");
  console.log("\n⚠️  repayWithERC3009 is still secure but:");
  console.log("   • User doesn't explicitly sign ERC-3009 params in VaultManager sig");
  console.log("   • Relies solely on USDC contract for ERC-3009 verification");
  console.log("   • Single layer of protection for ERC-3009 parameters");
  console.log("\n" + "=".repeat(80) + "\n");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
