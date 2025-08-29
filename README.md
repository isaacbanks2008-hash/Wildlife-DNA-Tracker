# 🦏 Wildlife DNA Tracker

Welcome to Wildlife DNA Tracker, a blockchain platform built on Stacks using Clarity smart contracts! This project addresses the real-world problem of illegal wildlife trade by tokenizing DNA samples from endangered species. By creating immutable, verifiable records of DNA profiles, we enable global tracking, prevent poaching and smuggling, and facilitate legal conservation efforts. Authorities, researchers, and NGOs can register, verify, and monitor samples to ensure compliance with international laws like CITES (Convention on International Trade in Endangered Species).

## ✨ Features

🧬 Tokenize DNA samples as unique NFTs for tamper-proof identification  
🔍 Real-time verification of sample authenticity and origin  
🚫 Blacklist mechanism to flag and prevent illegal trades  
📊 Track ownership and transfer history transparently  
🌍 Integrate with global databases for cross-border enforcement  
✅ Reporting tools for sightings, seizures, or legal trades  
🔒 Role-based access for authorized entities (e.g., governments, labs)  
📈 Analytics on species population and threat levels  

## 🛠 How It Works

**For Researchers and Labs**  
- Collect DNA from an endangered species (e.g., rhino horn or elephant tusk).  
- Generate a unique hash from the DNA sequence.  
- Call the `register-dna-sample` function in the DNA Token Contract with the hash, species ID, location data, and metadata.  
- Mint an NFT representing the sample, which is stored immutably on the blockchain.  

**For Authorities and Enforcement**  
- When intercepting a suspected illegal item, hash its DNA and use `verify-sample` in the Verification Contract to check against registered tokens.  
- If a match is found on the blacklist, trigger alerts via the Reporting Contract.  
- Legal transfers (e.g., for research) can be approved via the Ownership Transfer Contract, updating the chain of custody.  

**For Conservationists and NGOs**  
- Monitor trends using the Analytics Contract to query aggregated data on species threats.  
- Propose updates to species registries or blacklists through the Governance Contract for community consensus.  

That's it! The blockchain ensures all actions are transparent, auditable, and resistant to forgery, helping curb the $20 billion annual illegal wildlife trade market.

## 📜 Smart Contracts

This project involves 8 smart contracts written in Clarity, each handling a specific aspect of the platform for modularity and security:

1. **Species Registry Contract**: Manages a registry of endangered species, allowing authorized users to add or update species details (e.g., scientific name, threat level). Functions: `register-species`, `get-species-info`.  

2. **DNA Token Contract**: Handles minting and managing NFTs for DNA samples. Functions: `mint-dna-token`, `get-token-metadata`.  

3. **Ownership Transfer Contract**: Facilitates secure, audited transfers of DNA tokens (e.g., for legal custody changes). Functions: `transfer-token`, `approve-transfer`.  

4. **Verification Contract**: Verifies the authenticity of a DNA hash against registered tokens. Functions: `verify-sample`, `check-origin`.  

5. **Blacklist Contract**: Flags tokens associated with illegal activities, preventing further transfers. Functions: `add-to-blacklist`, `is-blacklisted`.  

6. **Reporting Contract**: Logs and queries reports of sightings, seizures, or trades. Functions: `submit-report`, `get-reports-by-species`.  

7. **Authority Contract**: Manages roles and permissions for users (e.g., admins, verifiers). Functions: `grant-role`, `revoke-role`.  

8. **Governance Contract**: Enables DAO-style voting for platform updates, like adding new species or policy changes. Functions: `propose-vote`, `cast-vote`.  

These contracts interact seamlessly (e.g., the DNA Token Contract calls the Authority Contract for permission checks), ensuring a robust, decentralized system.