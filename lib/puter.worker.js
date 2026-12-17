
const PROJECT_PREFIX = "roomify_project_";
const LEGACY_PROJECT_PREFIX = "roomie_project_";
const MIGRATION_FLAG_KEY = "roomify_migration_v1";

const jsonError = (status, message, extra = {}) =>
    new Response(JSON.stringify({ error: message, ...extra }), {
        status,
        headers: {
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*"
        }
    });

const migrateLegacyProjects = async (userPuter) => {
    try {
        if (await userPuter.kv.get(MIGRATION_FLAG_KEY)) {
            return;
        }

        const legacy = (await userPuter.kv.list(`${LEGACY_PROJECT_PREFIX}*`, true)) || [];

        for (const entry of legacy) {
            const project = entry?.value;
            const id = project?.id;
            if (!id) continue;

            const newKey = `${PROJECT_PREFIX}${id}`;

            if (!(await userPuter.kv.get(newKey))) {
                await userPuter.kv.set(newKey, project);
            }

            await userPuter.kv.del(entry.key);
        }

        await userPuter.kv.set(MIGRATION_FLAG_KEY, true);
    } catch (error) {
    }
}

const getUserId = async (userPuter) => {
    try {
        const user = await userPuter.auth.getUser();
        return user?.uuid || user?.id || null;
    } catch (error) {
        return null;
    }
}

router.post("/api/projects/save", async ({ request, user }) => {
    try {
        const userPuter = user?.puter;
        if (!userPuter) {
            return jsonError(401, "Authentication failed");
        }

        const body = await request.json();
        const project = body?.project;

        if (!project?.id || !project?.sourceImage) {
            return jsonError(400, "Project ID and source image both are required");
        }

        const userId = await getUserId(userPuter);
        if (!userId) {
            return jsonError(401, "Authentication failed");
        }

        await migrateLegacyProjects(userPuter);

        const payload = {
            ...project,
            ownerId: project.ownerId ?? userId,
            isPublic: body?.visibility === "public",
            updatedAt: new Date().toISOString(),
        }

        const key = `${PROJECT_PREFIX}${project.id}`;
        await userPuter.kv.set(key, payload);

        return {
            saved: true,
            id: project.id,
            project: payload
        }

    } catch (error) {
        return jsonError(500, "Failed to save project", { message: error.message || "Unknown Error" });
    }
});

router.get('/api/projects/list', async ({ user }) => {
    try {
        const userPuter = user?.puter;
        if (!userPuter) {
            return jsonError(401, 'Authentication failed');
        }

        const userId = await getUserId(userPuter);
        if (!userId) {
            return jsonError(401, 'Authentication failed');
        }

        await migrateLegacyProjects(userPuter);

        const projects = (await userPuter.kv.list(`${PROJECT_PREFIX}*`, true))
            .map(({ value }) => value)
            .filter((value) => value && typeof value === "object" && value.id)
            .sort((a, b) => (b?.timestamp || 0) - (a?.timestamp || 0));

        return {
            projects
        };
    } catch (error) {
        return jsonError(500, 'Failed to list projects', { message: error.message || 'Unknown error' });
    }
});

router.get('/api/projects/get', async ({ request, user }) => {
    try {
        const userPuter = user?.puter;
        if (!userPuter) {
            return jsonError(401, 'Authentication failed');
        }

        const userId = await getUserId(userPuter);
        if (!userId) {
            return jsonError(401, 'Authentication failed');
        }

        await migrateLegacyProjects(userPuter);

        const url = new URL(request.url);
        const id = url.searchParams.get('id');

        if (!id) {
            return jsonError(400, 'Project ID is required');
        }

        const key = `${PROJECT_PREFIX}${id}`;
        const project = await userPuter.kv.get(key);

        if (!project) {
            return jsonError(404, 'Project not found');
        }

        return {
            project
        };
    } catch (error) {
        return jsonError(500, 'Failed to get project', { message: error.message || 'Unknown error' });
    }
});
