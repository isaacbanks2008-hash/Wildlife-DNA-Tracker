import { describe, expect, it, vi, beforeEach } from "vitest";

// Interfaces for type safety
interface ClarityResponse<T> {
  ok: boolean;
  value: T | number; // number for error codes
}

interface TokenMetadata {
  dnaHash: Uint8Array;
  speciesId: number;
  location: string;
  collectionDate: number;
  minter: string;
  currentOwner: string;
  metadata: string;
  threatLevel: number;
}

interface EventRecord {
  eventType: string;
  timestamp: number;
  actor: string;
  details: string;
}

interface ContractState {
  tokenMetadata: Map<number, TokenMetadata>;
  tokenHistory: Map<string, EventRecord>; // Key as `${tokenId}-${eventId}`
  eventCounter: Map<number, number>;
  nftOwners: Map<number, string>; // Simulate NFT ownership
  tokenIdCounter: number;
  paused: boolean;
  contractOwner: string;
  authorityContract: string; // Mocked
  speciesRegistryContract: string; // Mocked
}

// Mock contract implementation
class DNATokenContractMock {
  private state: ContractState = {
    tokenMetadata: new Map(),
    tokenHistory: new Map(),
    eventCounter: new Map(),
    nftOwners: new Map(),
    tokenIdCounter: 0,
    paused: false,
    contractOwner: "deployer",
    authorityContract: "authority",
    speciesRegistryContract: "species-registry",
  };

  private MAX_METADATA_LEN = 500;
  private ERR_UNAUTHORIZED = 100;
  private ERR_PAUSED = 101;
  private ERR_INVALID_HASH = 102;
  private ERR_TOKEN_NOT_FOUND = 103;
  private ERR_INVALID_SPECIES = 104;
  private ERR_METADATA_TOO_LONG = 107;
  private ERR_NOT_OWNER = 109;

  // Mocked trait calls
  private mockAuthorityLab = new Map<string, boolean>([["lab1", true]]);
  private mockAuthorityAdmin = new Map<string, boolean>([["admin", true]]);
  private mockSpeciesExists = new Map<number, boolean>([[1, true]]);
  private mockSpeciesThreat = new Map<number, number>([[1, 3]]);

  private getBlockHeight = vi.fn().mockReturnValue(1000);

  private incrementTokenId(): number {
    this.state.tokenIdCounter += 1;
    return this.state.tokenIdCounter;
  }

  private logEvent(tokenId: number, eventType: string, details: string) {
    const currentCount = this.state.eventCounter.get(tokenId) ?? 0;
    const newCount = currentCount + 1;
    this.state.eventCounter.set(tokenId, newCount);
    const key = `${tokenId}-${newCount}`;
    this.state.tokenHistory.set(key, {
      eventType,
      timestamp: this.getBlockHeight(),
      actor: "tx-sender", // Mocked
      details,
    });
  }

  setAuthorityContract(caller: string, newAuthority: string): ClarityResponse<boolean> {
    if (caller !== this.state.contractOwner) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    this.state.authorityContract = newAuthority;
    return { ok: true, value: true };
  }

  setSpeciesRegistryContract(caller: string, newRegistry: string): ClarityResponse<boolean> {
    if (caller !== this.state.contractOwner) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    this.state.speciesRegistryContract = newRegistry;
    return { ok: true, value: true };
  }

  pauseContract(caller: string): ClarityResponse<boolean> {
    if (!this.mockAuthorityAdmin.get(caller)) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    this.state.paused = true;
    return { ok: true, value: true };
  }

  unpauseContract(caller: string): ClarityResponse<boolean> {
    if (!this.mockAuthorityAdmin.get(caller)) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    this.state.paused = false;
    return { ok: true, value: true };
  }

  mintDnaToken(
    caller: string,
    dnaHash: Uint8Array,
    speciesId: number,
    location: string,
    metadata: string,
    collectionDate: number
  ): ClarityResponse<number> {
    if (this.state.paused) {
      return { ok: false, value: this.ERR_PAUSED };
    }
    if (!this.mockAuthorityLab.get(caller)) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    if (!this.mockSpeciesExists.get(speciesId)) {
      return { ok: false, value: this.ERR_INVALID_SPECIES };
    }
    const threatLevel = this.mockSpeciesThreat.get(speciesId) ?? 0;
    if (dnaHash.length === 0) {
      return { ok: false, value: this.ERR_INVALID_HASH };
    }
    if (metadata.length > this.MAX_METADATA_LEN) {
      return { ok: false, value: this.ERR_METADATA_TOO_LONG };
    }
    const newTokenId = this.incrementTokenId();
    this.state.nftOwners.set(newTokenId, caller);
    this.state.tokenMetadata.set(newTokenId, {
      dnaHash,
      speciesId,
      location,
      collectionDate,
      minter: caller,
      currentOwner: caller,
      metadata,
      threatLevel,
    });
    this.logEvent(newTokenId, "mint", `Minted for species ${speciesId}`);
    return { ok: true, value: newTokenId };
  }

  transferToken(caller: string, tokenId: number, newOwner: string): ClarityResponse<boolean> {
    if (this.state.paused) {
      return { ok: false, value: this.ERR_PAUSED };
    }
    const metadata = this.state.tokenMetadata.get(tokenId);
    if (!metadata) {
      return { ok: false, value: this.ERR_TOKEN_NOT_FOUND };
    }
    if (metadata.currentOwner !== caller) {
      return { ok: false, value: this.ERR_NOT_OWNER };
    }
    this.state.nftOwners.set(tokenId, newOwner);
    this.state.tokenMetadata.set(tokenId, { ...metadata, currentOwner: newOwner });
    this.logEvent(tokenId, "transfer", `Transferred to ${newOwner}`);
    return { ok: true, value: true };
  }

  updateMetadata(caller: string, tokenId: number, newMetadata: string): ClarityResponse<boolean> {
    if (this.state.paused) {
      return { ok: false, value: this.ERR_PAUSED };
    }
    const metadata = this.state.tokenMetadata.get(tokenId);
    if (!metadata) {
      return { ok: false, value: this.ERR_TOKEN_NOT_FOUND };
    }
    if (metadata.currentOwner !== caller && !this.mockAuthorityAdmin.get(caller)) {
      return { ok: false, value: this.ERR_UNAUTHORIZED };
    }
    if (newMetadata.length > this.MAX_METADATA_LEN) {
      return { ok: false, value: this.ERR_METADATA_TOO_LONG };
    }
    this.state.tokenMetadata.set(tokenId, { ...metadata, metadata: newMetadata });
    this.logEvent(tokenId, "update", "Metadata updated");
    return { ok: true, value: true };
  }

  burnToken(caller: string, tokenId: number): ClarityResponse<boolean> {
    if (this.state.paused) {
      return { ok: false, value: this.ERR_PAUSED };
    }
    const metadata = this.state.tokenMetadata.get(tokenId);
    if (!metadata) {
      return { ok: false, value: this.ERR_TOKEN_NOT_FOUND };
    }
    if (metadata.currentOwner !== caller) {
      return { ok: false, value: this.ERR_NOT_OWNER };
    }
    this.state.tokenMetadata.delete(tokenId);
    this.state.nftOwners.delete(tokenId);
    this.logEvent(tokenId, "burn", "Token burned");
    return { ok: true, value: true };
  }

  getTokenMetadata(tokenId: number): ClarityResponse<TokenMetadata | null> {
    return { ok: true, value: this.state.tokenMetadata.get(tokenId) ?? null };
  }

  getTokenOwner(tokenId: number): ClarityResponse<string | null> {
    return { ok: true, value: this.state.nftOwners.get(tokenId) ?? null };
  }

  getEventHistory(tokenId: number, eventId: number): ClarityResponse<EventRecord | null> {
    const key = `${tokenId}-${eventId}`;
    return { ok: true, value: this.state.tokenHistory.get(key) ?? null };
  }

  getEventCount(tokenId: number): ClarityResponse<number> {
    return { ok: true, value: this.state.eventCounter.get(tokenId) ?? 0 };
  }

  isPaused(): ClarityResponse<boolean> {
    return { ok: true, value: this.state.paused };
  }

  getNextTokenId(): ClarityResponse<number> {
    return { ok: true, value: this.state.tokenIdCounter + 1 };
  }

  verifyDnaHash(tokenId: number, providedHash: Uint8Array): ClarityResponse<boolean> {
    const metadata = this.state.tokenMetadata.get(tokenId);
    if (!metadata) {
      return { ok: true, value: false };
    }
    return { ok: true, value: arraysEqual(metadata.dnaHash, providedHash) };
  }
}

// Helper function for array comparison
function arraysEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

// Test setup
const accounts = {
  deployer: "deployer",
  lab1: "lab1",
  admin: "admin",
  user1: "user1",
  user2: "user2",
};

const mockDnaHash = new Uint8Array(32).fill(1); // Sample buff 32

describe("DNATokenContract", () => {
  let contract: DNATokenContractMock;

  beforeEach(() => {
    contract = new DNATokenContractMock();
    vi.resetAllMocks();
  });

  it("should allow admin to pause and unpause the contract", () => {
    const pauseResult = contract.pauseContract(accounts.admin);
    expect(pauseResult).toEqual({ ok: true, value: true });
    expect(contract.isPaused()).toEqual({ ok: true, value: true });

    const unpauseResult = contract.unpauseContract(accounts.admin);
    expect(unpauseResult).toEqual({ ok: true, value: true });
    expect(contract.isPaused()).toEqual({ ok: true, value: false });
  });

  it("should prevent non-admin from pausing", () => {
    const pauseResult = contract.pauseContract(accounts.user1);
    expect(pauseResult).toEqual({ ok: false, value: 100 });
  });

  it("should allow authorized lab to mint a token", () => {
    const mintResult = contract.mintDnaToken(
      accounts.lab1,
      mockDnaHash,
      1,
      "Africa",
      "Sample metadata",
      1234567890
    );
    expect(mintResult).toEqual({ ok: true, value: 1 });

    const metadata = contract.getTokenMetadata(1);
    expect(metadata).toEqual({
      ok: true,
      value: expect.objectContaining({
        dnaHash: mockDnaHash,
        speciesId: 1,
        location: "Africa",
        metadata: "Sample metadata",
        threatLevel: 3,
      }),
    });

    const owner = contract.getTokenOwner(1);
    expect(owner).toEqual({ ok: true, value: accounts.lab1 });
  });

  it("should prevent unauthorized minting", () => {
    const mintResult = contract.mintDnaToken(
      accounts.user1,
      mockDnaHash,
      1,
      "Africa",
      "Sample metadata",
      1234567890
    );
    expect(mintResult).toEqual({ ok: false, value: 100 });
  });

  it("should prevent minting with invalid species", () => {
    const mintResult = contract.mintDnaToken(
      accounts.lab1,
      mockDnaHash,
      999,
      "Africa",
      "Sample metadata",
      1234567890
    );
    expect(mintResult).toEqual({ ok: false, value: 104 });
  });

  it("should prevent minting with long metadata", () => {
    const longMetadata = "a".repeat(501);
    const mintResult = contract.mintDnaToken(
      accounts.lab1,
      mockDnaHash,
      1,
      "Africa",
      longMetadata,
      1234567890
    );
    expect(mintResult).toEqual({ ok: false, value: 107 });
  });

  it("should allow owner to transfer token", () => {
    contract.mintDnaToken(
      accounts.lab1,
      mockDnaHash,
      1,
      "Africa",
      "Sample metadata",
      1234567890
    );

    const transferResult = contract.transferToken(accounts.lab1, 1, accounts.user2);
    expect(transferResult).toEqual({ ok: true, value: true });

    const owner = contract.getTokenOwner(1);
    expect(owner).toEqual({ ok: true, value: accounts.user2 });
  });

  it("should prevent non-owner from transferring", () => {
    contract.mintDnaToken(
      accounts.lab1,
      mockDnaHash,
      1,
      "Africa",
      "Sample metadata",
      1234567890
    );

    const transferResult = contract.transferToken(accounts.user1, 1, accounts.user2);
    expect(transferResult).toEqual({ ok: false, value: 109 });
  });

  it("should allow owner or admin to update metadata", () => {
    contract.mintDnaToken(
      accounts.lab1,
      mockDnaHash,
      1,
      "Africa",
      "Sample metadata",
      1234567890
    );

    const updateResult = contract.updateMetadata(accounts.lab1, 1, "Updated metadata");
    expect(updateResult).toEqual({ ok: true, value: true });

    const metadata = contract.getTokenMetadata(1);
    expect(metadata).toEqual({
      ok: true,
      value: expect.objectContaining({ metadata: "Updated metadata" }),
    });

    // Admin update
    const adminUpdate = contract.updateMetadata(accounts.admin, 1, "Admin updated");
    expect(adminUpdate).toEqual({ ok: true, value: true });
  });

  it("should prevent unauthorized metadata update", () => {
    contract.mintDnaToken(
      accounts.lab1,
      mockDnaHash,
      1,
      "Africa",
      "Sample metadata",
      1234567890
    );

    const updateResult = contract.updateMetadata(accounts.user1, 1, "Unauthorized update");
    expect(updateResult).toEqual({ ok: false, value: 100 });
  });

  it("should allow owner to burn token", () => {
    contract.mintDnaToken(
      accounts.lab1,
      mockDnaHash,
      1,
      "Africa",
      "Sample metadata",
      1234567890
    );

    const burnResult = contract.burnToken(accounts.lab1, 1);
    expect(burnResult).toEqual({ ok: true, value: true });

    const metadata = contract.getTokenMetadata(1);
    expect(metadata).toEqual({ ok: true, value: null });
  });

  it("should prevent non-owner from burning", () => {
    contract.mintDnaToken(
      accounts.lab1,
      mockDnaHash,
      1,
      "Africa",
      "Sample metadata",
      1234567890
    );

    const burnResult = contract.burnToken(accounts.user1, 1);
    expect(burnResult).toEqual({ ok: false, value: 109 });
  });

  it("should verify DNA hash correctly", () => {
    contract.mintDnaToken(
      accounts.lab1,
      mockDnaHash,
      1,
      "Africa",
      "Sample metadata",
      1234567890
    );

    const verifyCorrect = contract.verifyDnaHash(1, mockDnaHash);
    expect(verifyCorrect).toEqual({ ok: true, value: true });

    const wrongHash = new Uint8Array(32).fill(2);
    const verifyWrong = contract.verifyDnaHash(1, wrongHash);
    expect(verifyWrong).toEqual({ ok: true, value: false });
  });

  it("should log events correctly", () => {
    contract.mintDnaToken(
      accounts.lab1,
      mockDnaHash,
      1,
      "Africa",
      "Sample metadata",
      1234567890
    );

    const eventCount = contract.getEventCount(1);
    expect(eventCount).toEqual({ ok: true, value: 1 });

    const event = contract.getEventHistory(1, 1);
    expect(event).toEqual({
      ok: true,
      value: expect.objectContaining({ eventType: "mint" }),
    });
  });
});