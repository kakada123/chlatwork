# Threat model

## Protected against

| Attacker | What they get |
| --- | --- |
| Someone reading the database, a replica or a new backup | Ciphertext, wrapped keys and metadata |
| A developer or administrator using normal tools | The same. There is no master key or decrypt endpoint |
| Someone who steals a login session | Ciphertext. They could still delete the data |
| Someone who swaps, edits or moves ciphertext | Decryption fails and the vault locks |
| A malicious server offering weak KDF settings | The client refuses them |
| A server claiming the vault does not exist, or offering older keys | A device that opened the vault before stops and asks the user |
| A third-party ad or analytics script | It is not loaded on the protected page |

## Not protected against

| Attacker | Why |
| --- | --- |
| Someone who can change the JavaScript ChlatWork serves | The page that takes the passphrase comes from the same server. This is the main limit of encryption in a website |
| Malware or a malicious browser extension on the device | It can read the screen and keyboard |
| Someone who knows the passphrase or recovery key | They hold a key |
| Offline guessing of a weak passphrase | Argon2id slows guessing but cannot rescue a guessable passphrase |
| A server that withholds or deletes records | Availability cannot be enforced by encryption |
| A server lying to a device that never opened the vault | That device has nothing to compare with |

Server operators also see when someone uses the tracker, how many records exist, and their approximate sizes.

## Trust boundaries

```mermaid
flowchart LR
  P[Passphrase and recovery key] --> B[Browser memory]
  C[Served JavaScript] -- must be honest --> B
  B -- ciphertext only --> S[Server, database, backups]
```
