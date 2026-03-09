const { FileView, Plugin, TFile } = require("obsidian");

module.exports = class TabRabbitPlugin extends Plugin {
  constructor() {
    super(...arguments);
    this.hookInstalled = false;
    this.getLeafHookInstalled = false;
    this.forceNewTabLeaves = new WeakSet();
  }

  async onload() {
    this.installGetLeafHook();
    this.installOpenFileHook();
    this.registerEvent(
      this.app.workspace.on("active-leaf-change", () => {
        this.installOpenFileHook();
      })
    );
  }

  installGetLeafHook() {
    if (this.getLeafHookInstalled) {
      return;
    }

    const workspace = this.app.workspace;
    const originalGetLeaf = workspace.getLeaf.bind(workspace);

    workspace.getLeaf = (...args) => {
      const leaf = originalGetLeaf(...args);
      if (args[0] === "tab" && leaf) {
        this.forceNewTabLeaves.add(leaf);
      }
      return leaf;
    };

    this.register(() => {
      workspace.getLeaf = originalGetLeaf;
    });

    this.getLeafHookInstalled = true;
  }

  installOpenFileHook() {
    if (this.hookInstalled) {
      return;
    }

    const activeLeaf = this.app.workspace.activeLeaf;
    if (!activeLeaf) {
      return;
    }

    const proto = Object.getPrototypeOf(activeLeaf);
    const originalOpenFile = proto.openFile;
    const plugin = this;

    proto.openFile = async function(file, openState) {
      if (!(file instanceof TFile)) {
        return originalOpenFile.call(this, file, openState);
      }

      const existingFile = plugin.app.vault.getAbstractFileByPath(file.path);
      if (!(existingFile instanceof TFile)) {
        return originalOpenFile.call(this, file, openState);
      }

      if (plugin.consumeForceNewTabLeaf(this)) {
        return originalOpenFile.call(this, existingFile, openState);
      }

      const existingLeaf = plugin.findExistingLeafForFile(existingFile.path, this);
      if (existingLeaf) {
        plugin.app.workspace.setActiveLeaf(existingLeaf);
        return existingLeaf.view;
      }

      return originalOpenFile.call(this, existingFile, openState);
    };

    this.register(() => {
      proto.openFile = originalOpenFile;
    });

    this.hookInstalled = true;
  }

  consumeForceNewTabLeaf(leaf) {
    if (this.forceNewTabLeaves.has(leaf)) {
      this.forceNewTabLeaves.delete(leaf);
      return true;
    }

    return false;
  }

  findExistingLeafForFile(path, leafToIgnore) {
    let match = null;

    this.app.workspace.iterateAllLeaves((leaf) => {
      if (match) {
        return;
      }

      if (leaf === leafToIgnore) {
        return;
      }

      if (this.leafHasFile(leaf, path)) {
        match = leaf;
      }
    });

    return match;
  }

  leafHasFile(leaf, path) {
    const view = leaf.view;
    return view instanceof FileView && view.file?.path === path;
  }
};
