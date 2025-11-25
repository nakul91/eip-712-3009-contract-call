const { ethers } = require('ethers');

class EIP712Signer {
    constructor() {
        this.domain = {
            name: "VaultManager",
            version: "1",
            chainId: 1, // Can be changed based on your network
            verifyingContract: "0x0000000000000000000000000000000000000000" // Will be set when contract is deployed
        };

        this.types = {
            RepayPosition: [
                { name: "nftId", type: "uint256" },
                { name: "amount", type: "uint256" },
                { name: "nonce", type: "uint256" },
                { name: "deadline", type: "uint256" }
            ]
        };
    }

    setContractAddress(address) {
        this.domain.verifyingContract = address;
    }

    async signRepayPosition(privateKey, nftId, amount, nonce, deadline) {
        const wallet = new ethers.Wallet(privateKey);

        const value = {
            nftId: nftId,
            amount: amount,
            nonce: nonce,
            deadline: deadline
        };

        const signature = await wallet.signTypedData(this.domain, this.types, value);
        const sig = ethers.Signature.from(signature);

        return {
            v: sig.v,
            r: sig.r,
            s: sig.s,
            signature: signature
        };
    }

    async callRepayWithSig(
        contractAddress,
        relayerPrivateKey,
        nftId,
        amount,
        deadline,
        signature
    ) {
        // Mock provider - in real usage, connect to actual network
        console.log(`\n=== Calling repayWithSig ===`);
        console.log(`Contract: ${contractAddress}`);
        console.log(`NFT ID: ${nftId}`);
        console.log(`Amount: ${amount}`);
        console.log(`Deadline: ${deadline}`);
        console.log(`Signature: ${signature.signature}`);
        console.log(`v: ${signature.v}, r: ${signature.r}, s: ${signature.s}`);

        // In real implementation, you would:
        // const provider = new ethers.JsonRpcProvider('YOUR_RPC_URL');
        // const relayerWallet = new ethers.Wallet(relayerPrivateKey, provider);
        // const contract = new ethers.Contract(contractAddress, ABI, relayerWallet);
        // const tx = await contract.repayWithSig(nftId, amount, deadline, signature.v, signature.r, signature.s);
        // return tx;

        return {
            hash: '0x' + Math.random().toString(16).slice(2, 66),
            status: 'success'
        };
    }
}

module.exports = EIP712Signer;