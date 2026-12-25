import { Tabs } from '@heroui/react';
import * as React from 'react';
import { createRoot } from 'react-dom/client';

const app = 'localhost:3000';

function PanelTabs() {
    const [{ selected, tabs }, setPanel] = React.useState({
        selected: 'Overview',
        tabs: ['Overview', 'Pull request #12'],
    });
    return (
        <>
            <button onClick={() => setPanel({ selected: app, tabs: [...tabs, app] })} type="button">
                Start the app
            </button>
            <Tabs
                onSelectionChange={(key) => setPanel({ selected: String(key), tabs })}
                selectedKey={selected}
            >
                <Tabs.ListContainer>
                    <Tabs.List aria-label="Task panel">
                        {tabs.map((tab) => (
                            <Tabs.Tab id={tab} key={tab}>
                                {tab}
                                <Tabs.Indicator />
                            </Tabs.Tab>
                        ))}
                    </Tabs.List>
                </Tabs.ListContainer>
                <Tabs.Panel id={selected}>{selected}</Tabs.Panel>
            </Tabs>
        </>
    );
}

const mount = document.querySelector('#root');
if (mount) {
    createRoot(mount).render(
        <React.StrictMode>
            <PanelTabs />
        </React.StrictMode>
    );
}
