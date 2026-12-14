# Spec Delta

## Purpose

Links each perfume in AMIR to its Mercado Libre listing, by a suggestion from its name or by hand, so sales can be applied to the right physical stock and each perfume shows its listing's photo. AMIR never creates or deletes listings.

## ADDED Requirements

### Requirement: Import the seller's listings
AMIR SHALL read every listing of the connected account that is active, paused or out of stock, with its id, title, available quantity, status, permalink and main picture, and SHALL keep the latest values. Closed listings SHALL be left out. Importing SHALL be repeatable without creating duplicates.

#### Scenario: First import
- **WHEN** the account is connected for the first time and the seller has 40 active or paused listings
- **THEN** the integrations page lists 40 listings with title, SKU, status and photo

#### Scenario: Re-import
- **WHEN** the owner imports again after renaming a listing on Mercado Libre
- **THEN** the listing shows its new title and no listing appears twice

### Requirement: Suggest a link by name
The seller does not use SKUs. For each unlinked listing, AMIR SHALL suggest the unlinked product whose name (and brand, when given) appears in the listing's title, preferring the one whose size in ml and concentration also match the title, and the owner SHALL confirm it with one click. AMIR SHALL make no suggestion when no product fits or when two fit equally well, and SHALL never link without the owner's confirmation.

#### Scenario: Matching name
- **WHEN** a listing is titled "Perfume Y Eau De Parfum 50 Ml" and the owner has an unlinked product "Perfume Y", EDP 50 ml
- **THEN** the listing shows "Perfume Y" as the suggestion, and one click links them

#### Scenario: Size tells two presentations apart
- **WHEN** the owner has "Perfume Y" EDP 50 ml and "Perfume Y" EDP 100 ml, and a listing is titled "Perfume Y Eau De Parfum 100 Ml"
- **THEN** the suggestion is the 100 ml product

#### Scenario: No match
- **WHEN** no unlinked product's name appears in a listing's title
- **THEN** the listing appears as "Sin vincular" with no suggestion, and the options to pick a product or create one from it

#### Scenario: Ambiguous match
- **WHEN** two unlinked products fit a title equally well
- **THEN** AMIR makes no suggestion and the owner picks one

#### Scenario: Product already linked
- **WHEN** the only product that fits a title is already linked to another listing
- **THEN** AMIR does not suggest it

### Requirement: Link, unlink and create by hand
The owner SHALL be able to link an unlinked listing to any unlinked product, unlink a pair, and create a product from a listing with the listing's title as its name, the concentration and size read from the title when present, and an initial stock they enter. A product SHALL be linked to at most one listing and a listing to at most one product. No SKU is asked for.

#### Scenario: Manual link
- **WHEN** the owner links listing MLA123 to product "Perfume Y 50 ml"
- **THEN** the product shows MLA123's photo and future sales of MLA123 change its stock

#### Scenario: Create product from listing
- **WHEN** the owner creates a product from a listing titled "Agua Z Eau De Toilette 100 Ml" and enters an initial stock of 3
- **THEN** a product named "Agua Z Eau De Toilette 100 Ml", EDT, 100 ml, with 3 units exists, linked to the listing

#### Scenario: Unlink
- **WHEN** the owner unlinks a product from its listing
- **THEN** sales of that listing no longer change the product's stock and AMIR no longer updates the listing

### Requirement: Listings with variations are not supported
AMIR SHALL show listings that have variations as "con variantes, no soportada" and SHALL NOT link them or act on them.

#### Scenario: Listing with variations
- **WHEN** the import finds a listing with variations
- **THEN** it is listed as not supported and cannot be linked

### Requirement: Product photos
A product linked to a listing SHALL show the listing's main picture in the inventory table, on its page and in movement lists. A product without a listing SHALL show a neutral placeholder. AMIR SHALL show the picture as Mercado Libre serves it and SHALL NOT store image files.

#### Scenario: Photo in the inventory
- **WHEN** the owner opens the inventory and a product is linked to a listing with a picture
- **THEN** the row shows that picture as a thumbnail next to the product's name

#### Scenario: Photo changes on Mercado Libre
- **WHEN** the seller changes the listing's main picture on Mercado Libre and AMIR imports again
- **THEN** the product shows the new picture
