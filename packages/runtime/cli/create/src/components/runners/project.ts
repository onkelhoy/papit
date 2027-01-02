import path from "node:path";
import fs from "node:fs";

import { Arguments } from "@papit/arguments";
import { Terminal } from "@papit/terminal";
import { copyFolder, getLogoURL } from "../util";

/** What a project can start from, each one is a flag too: `--game`. */
export const PROJECT_TYPES = ["standard", "game"];

export async function projectRunner(createPackageLocation: string) {
    Terminal.write("Project Creation\n")
    Terminal.createSession();

    let type = PROJECT_TYPES.find(type => Arguments.has(type));
    if (type === undefined && Arguments.has("destination")) type = "standard"; // never prompts
    if (type === undefined)
    {
        Terminal.write("type of project");
        type = (await Terminal.option(PROJECT_TYPES)).text;
        Terminal.clearSession();
    }

    let name = Arguments.string("name");
    if (name === undefined)
    {
        const answer = await Terminal.prompt("name", true);
        name = answer.input;
    }

    let description = Arguments.string("description");
    if (description === undefined)
    {
        const ans = await Terminal.prompt("description", true);
        description = ans.input;
    }

    const repository = (Arguments.string("repository") ?? `https://github.com/${process.env.USER}/${name}`).replace(/\.git$/, '').replace(/^git\+/, '');

    // --destination: non-interactive, never removes anything
    const destinationArg = Arguments.string("destination");
    const destination = destinationArg !== undefined ? path.resolve(process.cwd(), destinationArg) : undefined;
    if (destination !== undefined && fs.existsSync(destination) && fs.readdirSync(destination).length > 0)
    {
        Terminal.error(`destination is not empty [${destination}]`);
        process.exit(1);
    }

    let location = destination ?? Arguments.string("location");
    if (location === undefined)
    {
        const answer = await Terminal.prompt(process.cwd(), true, process.cwd());
        location = path.join(answer.path, name);
    }

    Terminal.write();

    Terminal.createSession();
    await Terminal.sessionBlock(async () => {
        if (destination !== undefined || !fs.existsSync(location)) return;

        const canremove = await Terminal.confirm(`confirm to remove it [${location}]`);
        if (canremove)
        {
            fs.rmSync(location, { recursive: true, force: true });
        }
        else 
        {
            Terminal.error("must choose a empty location");
            process.exit(1);
        }
    });

    const confirmcreatinglocation = destination !== undefined || await Terminal.confirm("confirm location" + ` [${Terminal.yellow(location)}]`, true);
    if (!confirmcreatinglocation) 
    {

        Terminal.warn("abort");
        process.exit(0)
    }

    fs.mkdirSync(location, { recursive: true });

    Terminal.clearSession();
    Terminal.write();
    let license = Arguments.string("license") ?? "MIT";

    if (license === undefined)
    {
        const ans = await Terminal.prompt("license (default MIT)");
        license = ans.input;
    }

    // if (license)
    // {
    //     let licensefilelocation = Arguments.string("license-file-location");
    //     if (licensefilelocation === undefined)
    //     {
    //         const ans = await Terminal.prompt("license file location");
    //         licensefilelocation = ans.input;
    //     }

    //     if (fs.existsSync(licensefilelocation)) 
    //     {
    //         fs.copyFileSync(licensefilelocation, path.join(location, 'LICENSE'));
    //     }
    // }

    Terminal.clearSession();

    const initgit = !Arguments.has("skip-git"); //  || await Terminal.confirm("init with git?");
    if (initgit)
    {
        const { close, update } = Terminal.loading("git init", 3000, frame => {
            if (frame > 400) update("runnign slow");
            else if (frame > 800) update("something seems wrong");
            else if (frame > 1500) update("yeah somethign is very wrong");
        })
        await Terminal.execute("git init", { cwd: location });

        Terminal.clearSession();
        close();
    }

    // Copy project template, the game template goes over it
    const templates = ["project-template"];
    if (type === "game") templates.push("game-project-template");

    for (const template of templates)
    {
        await copyFolder(path.join(createPackageLocation, "asset", template), location, async (file, src) => {
            if (src.endsWith(".gitkeep")) return false;

            const final = file
                .replace(/VARIABLE_NAME/g, `@${name}/root`)
                .replace(/VARIABLE_SCOPE/g, `@${name}`)
                .replace(/VARIABLE_TITLE/g, name)
                .replace(/VARIABLE_DESCRIPTION/g, description)
                .replace(/VARIABLE_PROJECTLICENSE/g, license || "MIT")
                .replace(/VARIABLE_LOGO/g, getLogoURL(repository))
                .replace(/VARIABLE_GITHUB_REPO/g, repository)
                .replace(/VARIABLE_USER/g, process.env.USER ?? "anonymous");

            return final;
        });
    }


    if (initgit)
    {
        await Terminal.execute("git add .", { cwd: location });
        await Terminal.execute("git", location, ["commit", "-m", `init: ${name} initialized`]);
    }

    const { close } = Terminal.loading("installing", 20000);
    await Terminal.execute("npm install", { cwd: location });
    close();

    Terminal.clearSession();

    Terminal.write();
    Terminal.write("project initialized");
    Terminal.write("try it:");
    Terminal.write(" (1)", Terminal.yellow(`cd ${location}`));
    Terminal.write(" (2)", Terminal.yellow("npm start"));

    process.exit(0);
}