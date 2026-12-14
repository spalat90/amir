# Spec Delta

## Purpose

Applies Mercado Libre sales to the physical stock exactly once and keeps every linked listing at one unit while bottles remain (paused at zero), replacing the seller's manual reactivation after each sale.

## ADDED Requirements

### Requirement: A paid order takes stock off once
When an order for a linked listing is paid, AMIR SHALL record an OUT movement on the linked product for the quantity sold, with the reason "Venta ML #<order id>". AMIR SHALL record each order at most once, however many times it learns of it (polling, notifications, retries).

#### Scenario: Sale of a linked perfume
- **WHEN** a product with 4 bottles is linked to a listing and an order for 1 unit of that listing is paid
- **THEN** the product has 3 bottles and an OUT movement of −1, from 4 to 3, with the reason "Venta ML #<order id>"

#### Scenario: Same order seen twice
- **WHEN** AMIR learns of the same paid order from a notification and again from polling
- **THEN** only one movement exists for that order

#### Scenario: Order not yet paid
- **WHEN** AMIR sees an order that is not paid yet
- **THEN** it changes nothing and applies the order once it is paid

#### Scenario: Order for an unlinked listing
- **WHEN** a paid order is for a listing not linked to any product
- **THEN** stock is unchanged and the integrations page lists the sale as "sin producto vinculado"

#### Scenario: Sale with no physical stock left
- **WHEN** a paid order arrives for a product whose physical stock is already 0
- **THEN** stock stays 0, no movement is recorded, and the sale is flagged for the owner as "vendido sin stock en AMIR"

#### Scenario: Sale of an archived product
- **WHEN** a paid order arrives for a listing whose product is archived
- **THEN** stock is unchanged and the sale is flagged for the owner

### Requirement: The listing shows one unit while stock remains
For every linked product, AMIR SHALL keep the listing at one available unit and active while the product's physical stock is above 0, and SHALL pause it (out of stock) when the stock is 0. A listing the seller paused by hand on Mercado Libre SHALL be left paused. AMIR SHALL apply this after a sale and after any other change to the product's physical stock, and SHALL NOT change the listing's price, title, photos or any other field.

#### Scenario: Sold, bottles remain (reactivation)
- **WHEN** the last listed unit of a product with 4 bottles sells and its stock becomes 3
- **THEN** the listing is set back to 1 unit and active

#### Scenario: Sold, last bottle
- **WHEN** the last bottle of a product sells and its stock becomes 0
- **THEN** the listing stays paused (out of stock) and AMIR does not reactivate it

#### Scenario: Restocked in AMIR
- **WHEN** a product at 0 with a paused listing receives an entry of 2 bottles in AMIR
- **THEN** the listing is set to 1 unit and active

#### Scenario: Sold in person
- **WHEN** the owner records an exit that takes a linked product's stock to 0
- **THEN** the listing is paused

#### Scenario: Paused by the seller
- **WHEN** the seller paused a linked listing by hand on Mercado Libre and its product has stock
- **THEN** AMIR leaves the listing paused and shows it as "pausada por vos" on the integrations page

#### Scenario: Listing already right
- **WHEN** a stock change leaves a listing whose state is already right (1 unit and active with stock above 0, or paused at 0)
- **THEN** AMIR makes no call to change it

#### Scenario: Mercado Libre refuses the update
- **WHEN** Mercado Libre rejects reactivating a listing (closed, under review, or any error)
- **THEN** the stock change in AMIR still stands, the failure is recorded with Mercado Libre's message, and the integrations page offers to retry

### Requirement: Sales are found without the owner's help
AMIR SHALL look for new paid orders of the connected account at least every 10 minutes while the app is running, and SHALL also accept Mercado Libre's order notifications. The owner SHALL be able to trigger a search now. A notification SHALL be answered quickly and processed afterwards, and SHALL be accepted only for the connected seller.

#### Scenario: Polling finds a sale
- **WHEN** an order is paid and no notification arrives
- **THEN** within 10 minutes AMIR records its movement and updates the listing

#### Scenario: Notification for a sale
- **WHEN** Mercado Libre sends an order notification for the connected seller
- **THEN** AMIR answers it successfully and applies the order, once

#### Scenario: Notification for another seller
- **WHEN** a notification names a seller id no owner has connected
- **THEN** AMIR answers successfully and changes nothing

#### Scenario: Search now
- **WHEN** the owner clicks "Buscar ventas ahora" on the integrations page
- **THEN** AMIR checks for new paid orders immediately and shows what it applied

### Requirement: Cancelled sales are flagged, not restocked
When an order AMIR already applied is cancelled, AMIR SHALL NOT change the stock automatically. It SHALL flag the cancellation on the integrations page with a link to the product, so the owner can record an entry if the bottle came back.

#### Scenario: Cancelled after the sale
- **WHEN** a paid order AMIR applied is later cancelled
- **THEN** stock is unchanged and the integrations page shows "Venta cancelada: revisá si volvió el perfume" for that order

### Requirement: Integration log
AMIR SHALL record each import, applied sale, listing update, flagged sale and failure with its time and result, and the time of the last successful sync; the integrations page SHALL show the latest records, newest first, with that time. A poll that finds nothing only updates the last sync time, so the log is not flooded every few minutes.

#### Scenario: Reviewing what happened
- **WHEN** the owner opens the integrations page after a sale was applied and the listing reactivated
- **THEN** they see both events with their time, the order id and the product
