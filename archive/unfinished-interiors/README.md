# Unfinished: building interiors and an older car model

These files were part of a half-finished refactor (rooms you can walk into, sitting, dancing, an older car model).
They referenced code that no longer existed (`Area`, `collidersWithin`, `PARKED_CARS`, `Emote`, `Landmark.kind`),
which stopped the project from building, and nothing in the live game used them.

They are kept here, outside the build, so the work is not lost. To bring interiors back, restore the missing
pieces in `packages/shared/src/world.ts` and move the files back.
