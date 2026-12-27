import { herouiItemKey } from './heroui-item-key.mjs';
import { testRule } from './rule-tester.mjs';

testRule(
    'heroui-item-key',
    herouiItemKey,
    {
        valid: [
            '<Dropdown.Item id="archive" />',
            '<Dropdown.Item id={command.id} />',
            "<Dropdown.Item id={archived ? 'restore' : 'archive'} key={archived ? 'restore' : 'archive'} />",
            "<section id={open ? 'open' : 'closed'} />",
        ],
        invalid: [
            {
                code: "<Dropdown.Item id={archived ? 'restore' : 'archive'} />",
                errors: [{ messageId: 'changingId' }],
            },
            {
                code: "<ContextMenu.Item id={joined ? 'leave' : 'join'} textValue={label} />",
                errors: [{ messageId: 'changingId' }],
            },
        ],
    },
    'tsx'
);
