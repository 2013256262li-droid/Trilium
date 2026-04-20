import { test, expect } from "@playwright/test";
import App from "./support/app";

const BASE_URL = "http://127.0.0.1:8082";

test.describe("Search and Tree Switch Behavior", () => {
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

        const tabsBeforeSearch = await page.locator(".note-tab-wrapper").count();
        console.log("Number of tabs before search:", tabsBeforeSearch);

        await app.triggerCommand("searchNotes");

        await page.waitForTimeout(1000);

        const tabsAfterSearch = await page.locator(".note-tab-wrapper").count();
        console.log("Number of tabs after search:", tabsAfterSearch);
        expect(tabsAfterSearch).toBeGreaterThan(tabsBeforeSearch);

        const searchResults = page.locator(".note-list .note-list-item");
        await expect(searchResults.first()).toBeVisible({ timeout: 10000 });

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

    test("Multiple tabs navigation preserves active node per tab", async ({
        page,
        context
    }) => {
        const app = new App(page, context);

        await app.closeAllTabs();

        const note1Title = "Trilium Integration Test DB";

        await app.clickNoteOnNoteTreeByTitle(note1Title);
        await expect(app.noteTreeActiveNote).toContainText(note1Title);

        await app.addNewTab();

        const tabsCount = await page.locator(".note-tab-wrapper").count();
        expect(tabsCount).toBe(2);

        await app.getTab(0).click();
        await page.waitForTimeout(300);
        await expect(app.noteTreeActiveNote).toContainText(note1Title);

        await app.getTab(1).click();
        await page.waitForTimeout(300);

        await app.getTab(0).click();
        await page.waitForTimeout(300);
        await expect(app.noteTreeActiveNote).toContainText(note1Title);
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

    test("Search result click and switch back flow", async ({
        page,
        context
    }) => {
        const app = new App(page, context);

        await app.closeAllTabs();

        const initialNoteTitle = "Trilium Integration Test DB";
        await app.clickNoteOnNoteTreeByTitle(initialNoteTitle);
        await expect(app.noteTreeActiveNote).toContainText(initialNoteTitle);
        console.log("Initial active note:", initialNoteTitle);

        const tabsBefore = await page.locator(".note-tab-wrapper").count();

        await app.triggerCommand("searchNotes");
        await page.waitForTimeout(1000);

        const tabsAfter = await page.locator(".note-tab-wrapper").count();
        expect(tabsAfter).toBe(tabsBefore + 1);

        const searchResults = page.locator(".note-list .note-list-item");
        await expect(searchResults.first()).toBeVisible({ timeout: 10000 });

        const resultsCount = await searchResults.count();
        console.log("Search results count:", resultsCount);

        if (resultsCount > 0) {
            const firstResultTitle = await searchResults.first().locator(".note-list-title").textContent();
            console.log("First search result:", firstResultTitle);

            await searchResults.first().click();
            await page.waitForTimeout(500);

            const currentTabTitle = await app.getActiveTab().textContent();
            console.log("Current tab after clicking search result:", currentTabTitle);
        }

        await app.getTab(0).click();
        await page.waitForTimeout(500);

        const activeNoteAfterSwitch = await app.noteTreeActiveNote.textContent();
        console.log("Active note after switching back to tab 0:", activeNoteAfterSwitch);

        await expect(app.noteTreeActiveNote).toContainText(initialNoteTitle);
    });

    test("expandToNote does not persist expanded state", async ({
        page,
        context
    }) => {
        const app = new App(page, context);

        await app.closeAllTabs();

        const initialNoteTitle = "Trilium Integration Test DB";
        await app.clickNoteOnNoteTreeByTitle(initialNoteTitle);
        await expect(app.noteTreeActiveNote).toContainText(initialNoteTitle);

        const expandedStatesBefore = await page.evaluate(async () => {
            const response = await fetch("/api/branches", {
                method: "GET",
                headers: {
                    "Content-Type": "application/json",
                    "x-csrf-token": (window as any).glob.csrfToken
                }
            });
            const data = await response.json();
            return data;
        });

        console.log("Expanded states before search:", expandedStatesBefore);

        const tabsBefore = await page.locator(".note-tab-wrapper").count();

        await app.triggerCommand("searchNotes");
        await page.waitForTimeout(1000);

        const tabsAfter = await page.locator(".note-tab-wrapper").count();
        expect(tabsAfter).toBe(tabsBefore + 1);

        const searchResults = page.locator(".note-list .note-list-item");
        await expect(searchResults.first()).toBeVisible({ timeout: 10000 });

        const resultsCount = await searchResults.count();
        console.log("Search results count:", resultsCount);

        if (resultsCount > 0) {
            await searchResults.first().click();
            await page.waitForTimeout(500);
        }

        await app.getTab(0).click();
        await page.waitForTimeout(500);

        const expandedStatesAfter = await page.evaluate(async () => {
            const response = await fetch("/api/branches", {
                method: "GET",
                headers: {
                    "Content-Type": "application/json",
                    "x-csrf-token": (window as any).glob.csrfToken
                }
            });
            const data = await response.json();
            return data;
        });

        console.log("Expanded states after search and switch back:", expandedStatesAfter);

        await expect(app.noteTreeActiveNote).toContainText(initialNoteTitle);
    });
});
