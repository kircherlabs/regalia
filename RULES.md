# Rules interpretation

The primary reference is **Regalia Rules 1.0**, pages 1–4. The publisher supplied the Quarry mapping and confirmed the four florette connections. This document describes behavior where the printed rules require a digital interpretation.

## Board and actions

- There are 30 playable spaces. Eight are Lion spaces and six touch the central Regalia. The four florettes are connection markers. Every pair of spaces incident to the same florette shares an edge in the movement graph. Merely joining at another corner does not create an edge.
- The differently colored ring and chamber regions are spaces with identical movement rules. The main board renderer uses the same space IDs as the graph. The tests confirm both sides of every adjacency against the SVG geometry plus the florette cliques.
- Pawn placement, the action queue, and identity dealing are independent shuffles. The host or human plays first by default. Experienced play can choose a random first player. Rematches and simulations choose randomly.
- A Lion space closes when its occupying pawn makes a move out of it. An adjacent capture can replace its occupant before it closes. This allows capturing a pawn on an occupied Lion space as the printed movement notes specify.
- Neutral Tiles resolve from the queue before rotation. Follow the arrows to the next face-up tile, skipping consecutive Neutral Tiles. The activated tile moves to the bottom. Its former rank sets its capabilities even when the borrowed pawn’s own tile is locked. A trailing Neutral Tile with no face-up tile beneath it is inert. The queue does not wrap.
- The captured pawn’s tile flips after rotation only when the match continues. A finishing capture removes the pawn and records the action without flipping the tile.

## Victory and unresolved cases

1. A Chosen Pawn reaches the Regalia using any eligible tile in ranks 1–3, including a Neutral Tile. That winning move reveals its identity publicly.
2. Capturing the opponent’s Chosen Pawn wins immediately. This takes priority if the same capture also completes a Quarry. Because either player can command any legal pawn, the rules leave capturing one’s own Chosen Pawn unresolved. The digital edition awards the win to the opponent when that occurs.
3. A player wins when all three of their Quarry have been captured, regardless of who made the captures. Targets have no required order. The code has a defensive draw for simultaneous completion. The supplied Quarry sets cannot both complete in a reachable position with both Chosen Pawns alive. Every eligible pair needs at least five distinct captures, except sets whose completion would require an earlier Chosen Pawn elimination.
4. The fourth overall capture loses for the acting player unless an earlier victory condition decides the result.

The rulebook has no passing, forced repetition, or turn-limit rule. Repeated positions remain playable. The digital edition uses a defensive draw if an active player has zero generated legal moves because the printed rules do not provide a pass. Neither defensive draw occurred in the 10,000-game test run. Resignation is a digital match control.


