;; DNA Token Contract
;; This contract manages the minting, transfer, and metadata handling of NFTs representing DNA samples from endangered species.
;; It integrates with other contracts like Authority Contract for permissions and Species Registry for validation.
;; Features include: minting with metadata, ownership transfer, metadata updates, token burning, verification, and event logging.
;; Designed to be robust with error handling, permission checks, and immutability where appropriate.

;; Traits (assuming integration with other contracts)
(define-trait authority-trait
  (
    (is-lab-authorized (principal) (response bool uint))
    (is-admin (principal) (response bool uint))
  )
)

(define-trait species-registry-trait
  (
    (species-exists (uint) (response bool uint))
    (get-species-threat-level (uint) (response uint uint))
  )
)

;; Contract variables
(define-data-var contract-owner principal tx-sender)
(define-data-var token-id-counter uint u0)
(define-data-var paused bool false)
(define-data-var authority-contract principal tx-sender) ;; To be set to actual authority contract principal
(define-data-var species-registry-contract principal tx-sender) ;; To be set to actual species registry principal

;; NFT definition
(define-non-fungible-token dna-token uint)

;; Data maps
(define-map token-metadata
  { token-id: uint }
  {
    dna-hash: (buff 32),          ;; Unique DNA hash
    species-id: uint,             ;; Reference to species in registry
    location: (string-ascii 100), ;; Collection location
    collection-date: uint,        ;; Block height or timestamp
    minter: principal,            ;; Original minter
    current-owner: principal,     ;; Current owner
    metadata: (string-utf8 500),  ;; Additional descriptive metadata
    threat-level: uint            ;; Cached species threat level at mint time
  }
)

(define-map token-history
  { token-id: uint, event-id: uint }
  {
    event-type: (string-ascii 20), ;; e.g., "mint", "transfer", "update", "burn"
    timestamp: uint,
    actor: principal,
    details: (string-utf8 200)
  }
)

(define-map event-counter
  { token-id: uint }
  uint
)

;; Error constants
(define-constant ERR-UNAUTHORIZED u100)
(define-constant ERR-PAUSED u101)
(define-constant ERR-INVALID-HASH u102)
(define-constant ERR-TOKEN-NOT-FOUND u103)
(define-constant ERR-INVALID-SPECIES u104)
(define-constant ERR-INVALID-AMOUNT u105) ;; Not used but for consistency
(define-constant ERR-ALREADY_EXISTS u106)
(define-constant ERR-METADATA-TOO-LONG u107)
(define-constant ERR-INVALID-LOCATION u108)
(define-constant ERR-NOT-OWNER u109)
(define-constant ERR-CONTRACT-NOT-SET u110)

;; Private functions
(define-private (increment-token-id)
  (begin
    (var-set token-id-counter (+ (var-get token-id-counter) u1))
    (var-get token-id-counter)
  )
)

(define-private (log-event (token-id uint) (event-type (string-ascii 20)) (details (string-utf8 200)))
  (let
    (
      (current-count (default-to u0 (map-get? event-counter { token-id: token-id })))
      (new-count (+ current-count u1))
    )
    (map-set event-counter { token-id: token-id } new-count)
    (map-set token-history
      { token-id: token-id, event-id: new-count }
      {
        event-type: event-type,
        timestamp: block-height,
        actor: tx-sender,
        details: details
      }
    )
    (print { event: event-type, token-id: token-id, details: details })
  )
)

(define-private (check-authority-lab (caller principal))
  (contract-call? .authority-contract is-lab-authorized caller)
)

(define-private (check-authority-admin (caller principal))
  (contract-call? .authority-contract is-admin caller)
)

(define-private (check-species-exists (species-id uint))
  (contract-call? .species-registry-contract species-exists species-id)
)

(define-private (get-species-threat (species-id uint))
  (contract-call? .species-registry-contract get-species-threat-level species-id)
)

;; Admin functions
(define-public (set-authority-contract (new-authority principal))
  (if (is-eq tx-sender (var-get contract-owner))
    (ok (var-set authority-contract new-authority))
    (err ERR-UNAUTHORIZED)
  )
)

(define-public (set-species-registry-contract (new-registry principal))
  (if (is-eq tx-sender (var-get contract-owner))
    (ok (var-set species-registry-contract new-registry))
    (err ERR-UNAUTHORIZED)
  )
)

(define-public (pause-contract)
  (if (unwrap! (check-authority-admin tx-sender) (err ERR-UNAUTHORIZED))
    (ok (var-set paused true))
    (err ERR_UNAUTHORIZED)
  )
)

(define-public (unpause-contract)
  (if (unwrap! (check-authority-admin tx-sender) (err ERR-UNAUTHORIZED))
    (ok (var-set paused false))
    (err ERR_UNAUTHORIZED)
  )
)

;; Core functions
(define-public (mint-dna-token (dna-hash (buff 32)) (species-id uint) (location (string-ascii 100)) (metadata (string-utf8 500)) (collection-date uint))
  (let
    (
      (caller tx-sender)
      (new-token-id (increment-token-id))
      (threat-level (unwrap! (get-species-threat species-id) (err ERR-INVALID-SPECIES)))
    )
    (asserts! (not (var-get paused)) (err ERR-PAUSED))
    (asserts! (unwrap! (check-authority-lab caller) (err ERR-UNAUTHORIZED)) (err ERR_UNAUTHORIZED))
    (asserts! (unwrap! (check-species-exists species-id) (err ERR-INVALID-SPECIES)) (err ERR-INVALID-SPECIES))
    (asserts! (> (len dna-hash) u0) (err ERR-INVALID-HASH))
    (asserts! (<= (len metadata) u500) (err ERR-METADATA-TOO-LONG))
    (try! (nft-mint? dna-token new-token-id caller))
    (map-set token-metadata
      { token-id: new-token-id }
      {
        dna-hash: dna-hash,
        species-id: species-id,
        location: location,
        collection-date: collection-date,
        minter: caller,
        current-owner: caller,
        metadata: metadata,
        threat-level: threat-level
      }
    )
    (log-event new-token-id "mint" (concat "Minted for species " (int-to-ascii species-id)))
    (ok new-token-id)
  )
)

(define-public (transfer-token (token-id uint) (new-owner principal))
  (let
    (
      (metadata (unwrap! (map-get? token-metadata { token-id: token-id }) (err ERR-TOKEN-NOT-FOUND)))
      (current-owner (get current-owner metadata))
    )
    (asserts! (not (var-get paused)) (err ERR-PAUSED))
    (asserts! (is-eq tx-sender current-owner) (err ERR-NOT-OWNER))
    (try! (nft-transfer? dna-token token-id tx-sender new-owner))
    (map-set token-metadata
      { token-id: token-id }
      (merge metadata { current-owner: new-owner })
    )
    (log-event token-id "transfer" (concat "Transferred to " (principal-to-ascii new-owner)))
    (ok true)
  )
)

(define-public (update-metadata (token-id uint) (new-metadata (string-utf8 500)))
  (let
    (
      (metadata (unwrap! (map-get? token-metadata { token-id: token-id }) (err ERR-TOKEN-NOT-FOUND)))
      (current-owner (get current-owner metadata))
    )
    (asserts! (not (var-get paused)) (err ERR-PAUSED))
    (asserts! (or (is-eq tx-sender current-owner) (unwrap! (check-authority-admin tx-sender) (err ERR-UNAUTHORIZED))) (err ERR-UNAUTHORIZED))
    (asserts! (<= (len new-metadata) u500) (err ERR-METADATA-TOO-LONG))
    (map-set token-metadata
      { token-id: token-id }
      (merge metadata { metadata: new-metadata })
    )
    (log-event token-id "update" "Metadata updated")
    (ok true)
  )
)

(define-public (burn-token (token-id uint))
  (let
    (
      (metadata (unwrap! (map-get? token-metadata { token-id: token-id }) (err ERR-TOKEN-NOT-FOUND)))
      (current-owner (get current-owner metadata))
    )
    (asserts! (not (var-get paused)) (err ERR-PAUSED))
    (asserts! (is-eq tx-sender current-owner) (err ERR-NOT-OWNER))
    (try! (nft-burn? dna-token token-id tx-sender))
    (map-delete token-metadata { token-id: token-id })
    (log-event token-id "burn" "Token burned")
    (ok true)
  )
)

;; Read-only functions
(define-read-only (get-token-metadata (token-id uint))
  (map-get? token-metadata { token-id: token-id })
)

(define-read-only (get-token-owner (token-id uint))
  (nft-get-owner? dna-token token-id)
)

(define-read-only (get-event-history (token-id uint) (event-id uint))
  (map-get? token-history { token-id: token-id, event-id: event-id })
)

(define-read-only (get-event-count (token-id uint))
  (default-to u0 (map-get? event-counter { token-id: token-id }))
)

(define-read-only (is-paused)
  (var-get paused)
)

(define-read-only (get-next-token-id)
  (+ (var-get token-id-counter) u1)
)

(define-read-only (verify-dna-hash (token-id uint) (provided-hash (buff 32)))
  (match (map-get? token-metadata { token-id: token-id })
    metadata (is-eq (get dna-hash metadata) provided-hash)
    false
  )
)