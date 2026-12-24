import { isInDialog } from '../../hooks/browser/is-in-dialog.ts';
import { useCommandMenu } from '../shell/command-menu-provider.tsx';
import { useStartTask } from './use-start-task.ts';
import { useDesktopNewTask, useTaskShortcut } from './use-window-shortcut.ts';

export function NewTaskKeys({ slug }: { slug: string }) {
    const commandMenu = useCommandMenu();
    const startTask = useStartTask(slug);
    const run = () => {
        if (commandMenu.isOpen) {
            commandMenu.close();
        } else if (isInDialog(document.activeElement)) {
            return;
        }
        startTask();
    };
    useTaskShortcut('new-task', run);
    useDesktopNewTask(run);
    return null;
}
