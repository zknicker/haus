import { createRouter } from '../trpc.ts';
import { changeRepoFolderProcedure } from './change-repo-folder.ts';
import { checkComputerUpdateProcedure } from './check-update.ts';
import { desktopActivityProcedure } from './desktop-activity.ts';
import { linkRepoFoldersProcedure } from './link-repo-folders.ts';
import { listComputersProcedure } from './list.ts';
import { liveSetupProcedure } from './live-setup.ts';
import { computerLoginRouter } from './login/router.ts';
import { onDesktopActivityProcedure } from './on-desktop-activity.ts';
import { onComputerUpdatedProcedure } from './on-updated.ts';
import { refreshComputerInventoryProcedure } from './refresh-inventory.ts';
import { removeComputerRepoFolderProcedure } from './remove-repo-folder.ts';
import { removeComputerProcedure } from './remove.ts';
import { computerRepoFolderStatesProcedure } from './repo-folder-states.ts';
import { computerReposProcedure } from './repos.ts';
import { scanRepoFoldersProcedure } from './scan-repo-folders.ts';
import { setAgentAccessScopeProcedure } from './set-agent-access-scope.ts';
import { setComputerUseProcedure } from './set-computer-use.ts';
import { setReposFolderProcedure } from './set-repos-folder.ts';
import { computerSkillFileProcedure } from './skill-file.ts';
import { startComputerUpdateProcedure } from './start-update.ts';
import { computerStewardsProcedure } from './stewards.ts';
import { stopDesktopInputProcedure } from './stop-desktop-input.ts';
import { computerSystemLogProcedure } from './system-log.ts';
import { validateComputerProcedure } from './validate.ts';
import { watchPermissionProcedure } from './watch-permission.ts';

export const computerRouter = createRouter({
    changeRepoFolder: changeRepoFolderProcedure,
    checkUpdate: checkComputerUpdateProcedure,
    desktopActivity: desktopActivityProcedure,
    linkRepoFolders: linkRepoFoldersProcedure,
    list: listComputersProcedure,
    liveSetup: liveSetupProcedure,
    login: computerLoginRouter,
    onDesktopActivity: onDesktopActivityProcedure,
    onUpdated: onComputerUpdatedProcedure,
    remove: removeComputerProcedure,
    refreshInventory: refreshComputerInventoryProcedure,
    removeRepoFolder: removeComputerRepoFolderProcedure,
    repoFolderStates: computerRepoFolderStatesProcedure,
    repos: computerReposProcedure,
    scanRepoFolders: scanRepoFoldersProcedure,
    setAgentAccessScope: setAgentAccessScopeProcedure,
    setComputerUse: setComputerUseProcedure,
    setReposFolder: setReposFolderProcedure,
    skillFile: computerSkillFileProcedure,
    stewards: computerStewardsProcedure,
    stopDesktopInput: stopDesktopInputProcedure,
    systemLog: computerSystemLogProcedure,
    update: startComputerUpdateProcedure,
    validate: validateComputerProcedure,
    watchPermission: watchPermissionProcedure,
});
