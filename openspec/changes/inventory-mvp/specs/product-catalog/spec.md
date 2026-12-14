# Spec Delta

## Purpose

Keeps the owner's catalogue of perfumes, one product per presentation, so stock can be tracked per bottle size and concentration. The seller does not use SKUs, so none is asked for.

## ADDED Requirements

### Requirement: A product is one presentation of a perfume
A product SHALL have a name (required) and optionally a brand, a concentration (one of EDP, EDT, parfum, cologne, other), a size in millilitres (a positive whole number), a description and a minimum stock (a whole number, zero or more). Two sizes or concentrations of the same perfume SHALL be two products. A SKU MAY be stored but is never asked for or shown.

#### Scenario: Two sizes are two products
- **WHEN** the owner creates "Perfume Y" by "Brand X", EDP 50 ml, and "Perfume Y" by "Brand X", EDP 100 ml
- **THEN** both exist as separate products, each with its own stock

#### Scenario: Invalid size or minimum
- **WHEN** the owner enters a size of 0 ml or a negative minimum stock
- **THEN** the system rejects the product and says which field is wrong

### Requirement: Create a product
The system SHALL create a product with its inventory record in one step. The initial stock SHALL default to 0. If the initial stock is greater than zero, the system SHALL record an INITIAL movement for it.

#### Scenario: Product created (spec: product creation)
- **WHEN** the signed-in owner creates a product with a name
- **THEN** the product and its inventory record exist, with the stock entered

#### Scenario: Initial stock above zero
- **WHEN** the owner creates a product with an initial stock of 12
- **THEN** its stock is 12 and its history shows one INITIAL movement of +12, from 0 to 12

#### Scenario: Initial stock of zero
- **WHEN** the owner creates a product without entering an initial stock
- **THEN** its stock is 0 and its history has no movements

#### Scenario: Missing name
- **WHEN** the owner submits a product without a name
- **THEN** the system rejects it, says which field is missing, and keeps what was typed

### Requirement: SKU unique per owner
When a product has a SKU (stored, not shown), it SHALL be unique among one owner's products, archived ones included, compared without surrounding spaces and without regard to letter case. Different owners MAY use the same SKU.

#### Scenario: Duplicate SKU (spec: duplicate SKU)
- **WHEN** the owner creates a product with a SKU one of their products already has
- **THEN** the system rejects it, says the SKU is taken, and creates nothing

#### Scenario: Same SKU with different case
- **WHEN** a product has SKU "xy-edp-50" and the owner creates another with " XY-EDP-50 "
- **THEN** the system rejects it as a duplicate

#### Scenario: Same SKU for another owner
- **WHEN** owner B creates a product with a SKU owner A already uses
- **THEN** the system creates it

### Requirement: Edit a product
The owner SHALL be able to change a product's name, brand, concentration, size, description and minimum stock, under the same rules as creation. Editing SHALL NOT change the stock.

#### Scenario: Editing the minimum stock
- **WHEN** the owner changes a product's minimum stock from 2 to 5
- **THEN** the product shows a minimum of 5 and its stock and history are unchanged

#### Scenario: Editing to a taken stored SKU
- **WHEN** a stored SKU would end up equal to another product's stored SKU
- **THEN** the system rejects the edit and the product keeps its SKU

### Requirement: Archive and restore a product
The owner SHALL be able to archive a product instead of deleting it, and to restore it. An archived product SHALL keep its stock and its history. The system SHALL NOT offer deleting products.

#### Scenario: Archiving
- **WHEN** the owner archives a product with 4 units
- **THEN** it leaves the list of active products, keeps its 4 units and its history, and appears among archived products

#### Scenario: Restoring
- **WHEN** the owner restores an archived product
- **THEN** it returns to the active list and can take stock movements again

### Requirement: List and search products
The inventory page SHALL list the owner's active products, with its photo, name, brand, concentration and size, physical stock, minimum stock and a stock status. It SHALL offer a search by name or brand and a view of archived products. The stock status SHALL be "Sin stock" when the stock is 0, "Stock bajo" when the stock is above 0 and at or below the minimum, and "En stock" otherwise.

#### Scenario: Status from stock and minimum
- **WHEN** products have stock 0 (minimum 2), stock 2 (minimum 2), stock 3 (minimum 2) and stock 1 (no minimum)
- **THEN** their statuses are "Sin stock", "Stock bajo", "En stock" and "En stock"

#### Scenario: Search by part of the name or brand
- **WHEN** the owner searches "perfume y" or "marca x", in any letter case
- **THEN** the list shows the active products whose name or brand contains that text, and only those

#### Scenario: Archived products view
- **WHEN** the owner opens the archived products view
- **THEN** the list shows only archived products, with their stock
