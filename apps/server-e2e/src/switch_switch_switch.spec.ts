import { test, expect } from "@playwright/test";
import App from "./support/app";

const BASE_URL = "http://127.0.0.1:8082";

test.describe("Search and Tree Switch", () => {
    let csrfToken: string;

    test.beforeEach(async ({ page, context }) => {
        const app = new App(page, context);
        await app.goto();

        csrfToken = await page.evaluate(() => {
            return (window as any).glob.csrfToken;
        });

        expect(csrfToken).toBeTruthy();
    });

    test("Switching back to original tab after search preserves active node", async ({
        page,
        context
    }) => {
        const app = new App(page, context);

        await app.closeAllTabs();

        const testNoteTitle = "Trilium Integration Test DB";

        await app.clickNoteOnNoteTreeByTitle(testNoteTitle);

        await expect(app.getActiveTab()).toContainText(testNoteTitle);

        await expect(app.noteTreeActiveNote).toContainText(testNoteTitle);

        const activeNoteText = await app.noteTreeActiveNote.textContent();
        console.log("Active note before search:", activeNoteText);

        const searchString = "integration";

        const notesBeforeSearch = await page.locator(".note-tab-wrapper").count();
        console.log("Number of tabs before search:", notesBeforeSearch);

        await app.triggerCommand("searchNotes");

        await page.waitForTimeout(1000);

        const notesAfterSearch = await page.locator(".note-tab-wrapper").count();
        console.log("Number of tabs after search:", notesAfterSearch);
        expect(notesAfterSearch).toBeGreaterThan(notesBeforeSearch);

        const searchResults = page.locator(".note-list .note-list-item");
        await expect(searchResults.first()).toBeVisible({ timeout: 5000 });

        const resultsCount = await searchResults.count();
        console.log("Search results count:", resultsCount);

        if (resultsCount > 0) {
            await searchResults.first().click();

            await page.waitForTimeout(500);
        }

        await app.getTab(0).click();

        await page.waitForTimeout(500);

        const activeNoteAfterSwitch = await app.noteTreeActiveNote.textContent();
        console.log("Active note after switch back:", activeNoteAfterSwitch);

        await expect(app.noteTreeActiveNote).toContainText(testNoteTitle);

        await expect(app.getActiveTab()).toContainText(testNoteTitle);
    });

    test("Search notes are not added to recent notes", async ({ page, context }) => {
        const app = new App(page, context);

        await app.closeAllTabs();

        const testNoteTitle = "Trilium Integration Test DB";
        await app.clickNoteOnNoteTreeByTitle(testNoteTitle);

        await expect(app.getActiveTab()).toContainText(testNoteTitle);

        const recentNotesBefore = await page.evaluate(async () => {
            const response = await fetch("/api/quick-search/", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "x-csrf-token": (window as any).glob.csrfToken
                },
                body: JSON.stringify({
                    query: "",
                    limit: 20,
                    includeHist: true,
                    fastSearch: false
                })
            });
            const data = await response.json();
            return data.recentNotes || [];
        });

        console.log("Recent notes before search:", recentNotesBefore.length);

        await app.triggerCommand("searchNotes");

        await page.waitForTimeout(1000);

        await page.waitForResponse((resp) => resp.url().includes("/api/quick-search") && resp.ok());

        const recentNotesAfter = await page.evaluate(async () => {
            const response = await fetch("/api/quick-search/", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "x-csrf-token": (window as any).glob.csrfToken
                },
                body: JSON.stringify({
                    query: "",
                    limit: 20,
                    includeHist: true,
                    fastSearch: false
                })
            });
            const data = await response.json();
            return data.recentNotes || [];
        });

        console.log("Recent notes after search:", recentNotesAfter.length);

        const searchNotesInRecent = recentNotesAfter.filter((note: any) =>
            note.noteTitle && (note.noteTitle.includes("search") || note.noteTitle.includes("Search"))
        );

        console.log("Search notes in recent:", searchNotesInRecent.length);
        expect(searchNotesInRecent.length).toBe(0);
    });

    test("Invalid Recent Notes API works", async ({ page }) => {
        const invalidNotesResponse = await page.request.get(`${BASE_URL}/api/recent-notes/invalid`, {
            headers: { "x-csrf-token": csrfToken }
        });

        expect(invalidNotesResponse.ok()).toBeTruthy();
        const invalidNotes = await invalidNotesResponse.json();
        console.log("Invalid recent notes:", invalidNotes.length);
        expect(Array.isArray(invalidNotes)).toBe(true);
    });

    test("Clear Invalid Recent Notes API works", async ({ page }) => {
        const clearResponse = await page.request.delete(`${BASE_URL}/api/recent-notes/invalid`, {
            headers: { "x-csrf-token": csrfToken }
        });

        expect(clearResponse.ok()).toBeTruthy();
        const clearResult = await clearResponse.json();
        console.log("Clear invalid recent notes result:", clearResult);
        expect(clearResult.success).toBe(true);
        expect(typeof clearResult.deletedCount).toBe("number");
    });

    test("Clear All Recent Notes API works", async ({ page }) => {
        const clearResponse = await page.request.delete(`${BASE_URL}/api/recent-notes/all`, {
            headers: { "x-csrf-token": csrfToken }
        });

        expect(clearResponse.ok()).toBeTruthy();
        const clearResult = await clearResponse.json();
        console.log("Clear all recent notes result:", clearResult);
        expect(clearResult.success).toBe(true);
        expect(typeof clearResult.deletedCount).toBe("number");
    });
});
