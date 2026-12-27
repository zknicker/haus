DO $$
BEGIN
    IF EXISTS (
        SELECT server_id FROM browser_routes
        GROUP BY server_id HAVING count(DISTINCT computer_id) > 1
    ) THEN
        RAISE EXCEPTION 'Resolve conflicting browser devices on the same server before migrating site restrictions';
    END IF;
END $$;
--> statement-breakpoint
CREATE TEMP TABLE merged_browser_routes ON COMMIT DROP AS
SELECT server_id, computer_id, array_agg(DISTINCT domain ORDER BY domain) AS domains
FROM browser_routes, unnest(domains) AS domain
GROUP BY server_id, computer_id;
--> statement-breakpoint
ALTER TABLE browser_routes DROP CONSTRAINT browser_routes_agent_fk;
--> statement-breakpoint
ALTER TABLE browser_routes DROP COLUMN agent_id;
--> statement-breakpoint
DELETE FROM browser_routes;
--> statement-breakpoint
ALTER TABLE browser_routes ADD PRIMARY KEY (server_id);
--> statement-breakpoint
ALTER TABLE browser_routes ADD CONSTRAINT browser_routes_server_id_servers_id_fk
    FOREIGN KEY (server_id) REFERENCES servers(id) ON DELETE CASCADE;
--> statement-breakpoint
INSERT INTO browser_routes (server_id, computer_id, domains)
SELECT server_id, computer_id, domains FROM merged_browser_routes;
