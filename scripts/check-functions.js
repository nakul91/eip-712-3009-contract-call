require('dotenv').config();
const { ethers } = require("hardhat");
const fs = require('fs');

async function main() {
  if (!fs.existsSync('deployment.json')) {
    console.log("Please run deployment script first!");
    return;
  }

  const deployment = JSON.parse(fs.readFileSync('deployment.json', 'utf8'));
  
  const provider = ethers.provider;
  const vaultManagerAddress = deployment.contracts.VaultManager;

  console.log(`\nChecking deployed contract at: ${vaultManagerAddress}`);
  
  // Get the contract code
  const code = await provider.getCode(vaultManagerAddress);
  console.log(`Contract bytecode length: ${code.length} characters`);
  
  // Try to get the contract interface
  const VaultManager = await ethers.getContractFactory("VaultManager");
  const vaultManager = VaultManager.attach(vaultManagerAddress);
  
  console.log("\n=== Checking function availability ===");
  
  // List of functions to check
  const functionsToCheck = [
    'repay',
    'repayWithSig',
    'repayWithERC3009',
    'repayWithERC3009Single',
    'repayWithSigNoTransfer',
    'createPosition',
    'getPosition',
    'getNonce'
  ];
  
  for (const funcName of functionsToCheck) {
    try {
      const fragment = vaultManager.interface.getFunction(funcName);
      if (fragment) {
        console.log(`✅ ${funcName}: EXISTS in ABI`);
      }
    } catch (error) {
      console.log(`❌ ${funcName}: NOT FOUND in ABI`);
    }
  }
  
  console.log("\n=== Testing actual contract calls ===");
  
  // Try to call a view function to confirm contract is deployed
  try {
    const nonce = await vaultManager.getNonce(ethers.ZeroAddress);
    console.log(`✅ getNonce() works - returned: ${nonce}`);
  } catch (error) {
    console.log(`❌ getNonce() failed:`, error.message);
  }
  
  // Check if repayWithERC3009Single selector exists in bytecode
  const selector = vaultManager.interface.getFunction('repayWithERC3009Single').selector;
  console.log(`\nrepayWithERC3009Single selector: ${selector}`);
  
  if (code.includes(selector.slice(2))) {
    console.log(`✅ Selector found in deployed bytecode`);
  } else {
    console.log(`❌ Selector NOT found in deployed bytecode`);
    console.log(`\n⚠️  WARNING: The deployed contract does not include repayWithERC3009Single!`);
    console.log(`   You need to redeploy the contract with the updated code.`);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
