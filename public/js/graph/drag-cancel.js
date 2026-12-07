// vis-network handles Hammer's panend but leaves its drag state set on pancancel.
export function handleCancelledGraphDrag(network) {
  network.canvas?.hammer?.on('pancancel', event => {
    if (network.interactionHandler.drag.dragging) network.body.eventListeners.onDragEnd(event);
  });
}
