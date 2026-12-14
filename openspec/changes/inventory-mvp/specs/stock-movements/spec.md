# Spec Delta

## Purpose

Keeps each perfume's physical stock as the source of truth and records every change to it as an auditable movement, so stock can never change silently, go negative or be corrupted by two changes at once.

## ADDED Requirements

### Requirement: Physical stock per product
Every product SHALL have exactly one physical stock, a whole number of units, never negative. Physical stock SHALL change only through a recorded movement.

#### Scenario: No change without a movement
- **WHEN** any operation changes a product's physical stock
- **THEN** a movement exists for that change, with the stock before and after matching the change

### Requirement: Stock movements
A movement SHALL have a type (INITIAL, IN, OUT or ADJUSTMENT), a signed quantity change, the stock before and after, an optional reason, the user who made it and the moment it happened. Movements SHALL be permanent: they are never edited or deleted.

#### Scenario: Stock entry (spec: stock entry)
- **WHEN** a product has 10 units and the owner adds 5
- **THEN** its stock is 15 and an IN movement of +5, from 10 to 15, is recorded

#### Scenario: Stock exit
- **WHEN** a product has 10 units and the owner removes 4 with the reason "venta en local"
- **THEN** its stock is 6 and an OUT movement of −4, from 10 to 6, with that reason is recorded

#### Scenario: Stock adjustment (spec: stock adjustment)
- **WHEN** a product has 10 units and the owner sets its stock to 7
- **THEN** its stock is 7 and an ADJUSTMENT movement with delta −3, from 10 to 7, is recorded

#### Scenario: Adjustment upward
- **WHEN** a product has 2 units and the owner sets its stock to 6
- **THEN** its stock is 6 and an ADJUSTMENT movement of +4, from 2 to 6, is recorded

#### Scenario: Adjustment to the same quantity
- **WHEN** a product has 7 units and the owner sets its stock to 7
- **THEN** the system records nothing and says the stock did not change

#### Scenario: Entry or exit of zero or less
- **WHEN** the owner adds or removes 0 units, a negative number or a fraction
- **THEN** the system rejects it and nothing changes

### Requirement: Stock never goes negative
The system SHALL reject any change whose result would be below zero, leaving the stock and the history as they were.

#### Scenario: Removing more than there is (spec: negative stock prevention)
- **WHEN** a product has 3 units and the owner tries to remove 5
- **THEN** the system rejects it, says only 3 are available, and the stock stays 3 with no new movement

#### Scenario: Setting a negative quantity
- **WHEN** the owner sets a product's stock to −1
- **THEN** the system rejects it and nothing changes

### Requirement: Archived products take no movements
The system SHALL reject stock changes on an archived product.

#### Scenario: Entry on an archived product
- **WHEN** the owner tries to add units to an archived product
- **THEN** the system rejects it, says the product is archived, and nothing changes

### Requirement: Atomic and concurrency-safe changes
A stock change and its movement SHALL be saved together or not at all. Two changes to the same product at the same time SHALL both be applied one after the other, each on the stock the other left, or one SHALL be rejected; neither SHALL be lost or computed on a stale stock.

#### Scenario: Two exits at once
- **WHEN** a product has 10 units and two requests to remove 3 units arrive at the same time
- **THEN** the stock ends at 4, two OUT movements exist (10→7 and 7→4), and no movement has a stale "before" value

#### Scenario: Two exits that do not both fit
- **WHEN** a product has 5 units and two requests to remove 3 units arrive at the same time
- **THEN** one succeeds (5→2), the other is rejected as exceeding the stock, and the stock ends at 2

#### Scenario: Failure while saving
- **WHEN** saving the movement fails after the stock was computed
- **THEN** the stock is unchanged and no movement is recorded

### Requirement: Movement history
The system SHALL show a product's movements, newest first, each with its type, quantity change, stock before and after, reason, and date and time in Buenos Aires time. It SHALL also show the owner's most recent movements across all products, with the product each belongs to.

#### Scenario: A product's history (spec: audit history)
- **WHEN** the owner opens a product after a stock change
- **THEN** the change is listed with its type, quantity, previous stock, new stock and timestamp

#### Scenario: Recent movements across products
- **WHEN** the owner opens the movements page
- **THEN** it lists their most recent movements, newest first, each naming its product and SKU
