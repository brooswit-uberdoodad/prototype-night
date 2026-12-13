# Static Void

Dependency-free JavaScript voxel world core. Run `bun test` here.

Read one MagicaVoxel model per Uint8Array with readVox. World.set takes integer XYZ coordinates and a shared array of entries. An entry contains object.model (asset key), offset in metres from tile centre, rotation in radians around Y, scale in metres per voxel on each axis and solid. Tiles span two metres. Chunks span 16 tiles on each axis.

Pass world.near(playerPositionsInMetres, chunkRadius) and a model dictionary to compile. Recompile when the active chunks change. Draw transforms take voxel boundary coordinates. The solid flag generates oriented boxes using six greedy merge orders, without a guarantee of global minimality. blocked tests an upright cylinder against the boxes.

wave.js offers a six-direction Wave Function Collapse solver with equal weights. Pass integer XYZ cells, a domain function returning bit masks in north, west, south, east, up, down order and a seeded random function. A contradiction returns null. Global reachability is the caller's responsibility.

walker builds an index over static colliders. Call move(dx,dz,seconds,jump) each frame. The upright body can climb 24 cm steps and has a 29 cm radius.
