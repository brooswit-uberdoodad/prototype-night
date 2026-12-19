// Pointer lock on the game canvas, for PrototypeNightPointerLock.cs. The C# side
// asks only right after a left click on the game, so the browser counts the
// request as the player's own gesture. Esc is the browser's; Exit is called when
// the Goals panel opens or play stops. Nothing here listens to or sends anything.
mergeInto(LibraryManager.library, {
  PrototypeNightPointer_Request: function () {
    var canvas = Module['canvas'];
    if (!canvas || !canvas.requestPointerLock || document.pointerLockElement === canvas) return;
    try {
      var pending = canvas.requestPointerLock();
      // Newer browsers return a promise that rejects when they refuse; the C# side drops the ask.
      if (pending && typeof pending.catch === 'function') pending.catch(function () {});
    } catch (e) {}
  },
  PrototypeNightPointer_Exit: function () {
    var canvas = Module['canvas'];
    if (canvas && document.pointerLockElement === canvas && document.exitPointerLock) document.exitPointerLock();
  },
  PrototypeNightPointer_Locked: function () {
    var canvas = Module['canvas'];
    return canvas && document.pointerLockElement === canvas ? 1 : 0;
  }
});
