const { ethers } = require('ethers');
const EIP712Signer = require('./eip712-signer');

async function demo() {
    console.log('=== EIP-712 Signature Demo ===\n');

    // Please provide your two private keys here
    const OWNER_PRIVATE_KEY = "YOUR_OWNER_PRIVATE_KEY_HERE";
    const RELAYER_PRIVATE_KEY = "YOUR_RELAYER_PRIVATE_KEY_HERE";

    if (OWNER_PRIVATE_KEY === "YOUR_OWNER_PRIVATE_KEY_HERE" || RELAYER_PRIVATE_KEY === "YOUR_RELAYER_PRIVATE_KEY_HERE") {
        console.log("Please update the private keys in demo.js file!");
        return;
    }

    // Initialize the signer
    const signer = new EIP712Signer();
    const contractAddress = "0x1234567890123456789012345678901234567890"; // Mock address
    signer.setContractAddress(contractAddress);

    // Get wallet addresses
    const ownerWallet = new ethers.Wallet(OWNER_PRIVATE_KEY);
    const relayerWallet = new ethers.Wallet(RELAYER_PRIVATE_KEY);

    console.log(`Owner Address: ${ownerWallet.address}`);
    console.log(`Relayer Address: ${relayerWallet.address}\n`);

    // Demo parameters
    const nftId = 1;
    const amount = ethers.parseEther("100"); // 100 tokens
    const nonce = 0; // First transaction for this owner
    const deadline = Math.floor(Date.now() / 1000) + 3600; // 1 hour from now

    console.log('=== Signing Transaction (Owner) ===');
    console.log(`NFT ID: ${nftId}`);
    console.log(`Amount: ${ethers.formatEther(amount)} ETH`);
    console.log(`Nonce: ${nonce}`);
    console.log(`Deadline: ${new Date(deadline * 1000).toISOString()}`);

    // Owner signs the repayment
    const signature = await signer.signRepayPosition(
        OWNER_PRIVATE_KEY,
        nftId,
        amount,
        nonce,
        deadline
    );

    console.log(`\nSignature created:`);
    console.log(`v: ${signature.v}`);
    console.log(`r: ${signature.r}`);
    console.log(`s: ${signature.s}`);
    console.log(`Full signature: ${signature.signature}`);

    // Relayer submits the transaction
    console.log('\n=== Relayer Submitting Transaction ===');
    const result = await signer.callRepayWithSig(
        contractAddress,
        RELAYER_PRIVATE_KEY,
        nftId,
        amount,
        deadline,
        signature
    );

    console.log(`\nTransaction Result:`);
    console.log(`Hash: ${result.hash}`);
    console.log(`Status: ${result.status}`);
}

// Function to generate example private keys (for testing only)
function generateExampleKeys() {
    console.log('=== Example Private Keys (FOR TESTING ONLY) ===');
    const wallet1 = ethers.Wallet.createRandom();
    const wallet2 = ethers.Wallet.createRandom();

    console.log(`Owner Private Key: ${wallet1.privateKey}`);
    console.log(`Owner Address: ${wallet1.address}`);
    console.log(`Relayer Private Key: ${wallet2.privateKey}`);
    console.log(`Relayer Address: ${wallet2.address}\n`);
}

// Uncomment to generate example keys
// generateExampleKeys();

demo().catch(console.error);