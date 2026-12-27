CREATE TEMP TABLE site_rules ON COMMIT DROP AS
SELECT DISTINCT server_id, computer_id, domain
FROM browser_routes, unnest(domains) AS domain
WHERE NOT EXISTS (
    SELECT 1 FROM unnest(domains) AS parent WHERE domain LIKE '%.' || parent
);
--> statement-breakpoint
DELETE FROM browser_routes;
--> statement-breakpoint
ALTER TABLE browser_routes DROP CONSTRAINT browser_routes_pkey,
    DROP COLUMN domains, ADD COLUMN domain text NOT NULL;
--> statement-breakpoint
ALTER TABLE browser_routes ADD CONSTRAINT browser_routes_server_id_domain_pk PRIMARY KEY(server_id, domain);
--> statement-breakpoint
INSERT INTO browser_routes (server_id, computer_id, domain) SELECT server_id, computer_id, domain FROM site_rules;
