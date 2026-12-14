# Spec Delta

## Purpose

Lets the owner connect their Mercado Libre seller account to AMIR once, and keeps that connection usable (or says plainly when it is not) so listings and sales can be synced.

## ADDED Requirements

### Requirement: Connect a Mercado Libre account
The owner SHALL be able to connect one Mercado Libre seller account (Argentina) by authorizing AMIR on Mercado Libre. AMIR SHALL store the account's seller id and nickname and the tokens needed to act on it.

#### Scenario: Successful connection
- **WHEN** the owner clicks "Conectar Mercado Libre" on the settings page and authorizes AMIR on Mercado Libre
- **THEN** they return to AMIR, the settings page shows the account's nickname as connected, and a first import of listings starts

#### Scenario: Authorization refused
- **WHEN** the owner cancels or denies the authorization on Mercado Libre
- **THEN** they return to the settings page with a message saying the account was not connected, and nothing is stored

#### Scenario: Forged or stale callback
- **WHEN** a callback arrives without the state AMIR issued for that owner's session, or with one already used
- **THEN** AMIR rejects it and stores nothing

#### Scenario: One account per owner
- **WHEN** an owner who already has a connected account connects a different seller account
- **THEN** AMIR asks them to disconnect the current one first and keeps the current one

### Requirement: Tokens stay secret and fresh
AMIR SHALL store Mercado Libre tokens encrypted, SHALL never send them to the browser, and SHALL refresh the access token before it expires, keeping the newest refresh token.

#### Scenario: Expired access token
- **WHEN** AMIR needs to call Mercado Libre and the stored access token has expired
- **THEN** it refreshes the token, stores the new pair, and makes the call

#### Scenario: Tokens never reach the browser
- **WHEN** any AMIR page or response is rendered
- **THEN** it contains no Mercado Libre access or refresh token

### Requirement: Lost connection is visible
When Mercado Libre rejects the stored credentials (revoked access, refresh failure), AMIR SHALL mark the connection as needing re-authorization, stop calling Mercado Libre for that owner, and say so on the settings and integrations pages. Stock in AMIR SHALL keep working.

#### Scenario: Revoked access
- **WHEN** the token refresh fails because the owner revoked AMIR's access on Mercado Libre
- **THEN** the integrations page shows "Reconectá Mercado Libre", syncing stops, and manual stock changes still work

#### Scenario: Reconnecting
- **WHEN** the owner reconnects the same seller account
- **THEN** existing links, sales and history are kept and syncing resumes

### Requirement: Disconnect
The owner SHALL be able to disconnect the account. Disconnecting SHALL delete the stored tokens and stop all syncing, and SHALL keep links, recorded sales and movements.

#### Scenario: Disconnecting
- **WHEN** the owner disconnects Mercado Libre
- **THEN** the tokens are deleted, no further call is made to Mercado Libre, and products keep their photos and history
