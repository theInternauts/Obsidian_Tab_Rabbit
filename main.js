const { FileView, Plugin, TFile } = require("obsidian");

module.exports = class TabRabbitPlugin extends Plugin {
  constructor() {
    super(...arguments);
    this.hookInstalled = false;
  }

  async onload() {
    this.installOpenFileHook();
    this.registerEvent(
      this.app.workspace.on("active-leaf-change", () => {
        this.installOpenFileHook();
      })
    );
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
