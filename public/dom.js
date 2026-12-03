// Tiny DOM helper shared by the UI scripts. All text goes in through textContent.
window.SGDom = {
  el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  },
};
