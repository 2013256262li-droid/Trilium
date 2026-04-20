import type { Request } from "express";

import becca from "../../becca/becca.js";
import beccaService from "../../becca/becca_service.js";
import ValidationError from "../../errors/validation_error.js";
import cls from "../../services/cls.js";
import log from "../../services/log.js";
import searchService from "../../services/search/services/search.js";
import sql from "../../services/sql.js";
import utils from "../../services/utils.js";

function getAutocomplete(req: Request) {
    if (typeof req.query.query !== "string") {
        throw new ValidationError("Invalid query data type.");
    }
    const query = (req.query.query || "").trim();
    const fastSearch = String(req.query.fastSearch).toLowerCase() !== "false";

    const activeNoteId = req.query.activeNoteId || "none";

    let results;

    const timestampStarted = Date.now();

    if (query.length === 0 && typeof activeNoteId === "string") {
        results = getRecentNotes(activeNoteId);
    } else {
        results = searchService.searchNotesForAutocomplete(query, fastSearch);
    }

    const msTaken = Date.now() - timestampStarted;

    if (msTaken >= 100) {
        log.info(`Slow autocomplete took ${msTaken}ms`);
    }

    return results;
}

function getRecentNotes(activeNoteId: string) {
    let extraCondition = "";
    const params = [activeNoteId];

    const hoistedNoteId = cls.getHoistedNoteId();
    if (hoistedNoteId !== "root") {
        extraCondition = `AND recent_notes.notePath LIKE ?`;
        params.push(`%${hoistedNoteId}%`);
    }

    const recentNotes = becca.getRecentNotesFromQuery(
        `
    SELECT
        recent_notes.*,
        CASE WHEN notes.noteId IS NOT NULL AND notes.isDeleted = 0 THEN 0 ELSE 1 END AS isInvalid
    FROM
        recent_notes
        LEFT JOIN notes USING(noteId)
    WHERE
        (notes.noteId IS NULL OR notes.noteId != ?)
        ${extraCondition}
    ORDER BY
        utcDateCreated DESC
    LIMIT 200`,
        params
    );

    return recentNotes.map((rn: any) => {
        const notePathArray = rn.notePath.split("/");
        const noteId = notePathArray[notePathArray.length - 1];
        const isInvalid = rn.isInvalid === 1;

        let title: string | null = null;
        let icon: string | null = null;
        let notePathTitle: string | null = null;

        if (!isInvalid) {
            const result = beccaService.getNoteTitleAndIcon(noteId);
            title = result.title;
            icon = result.icon;
            notePathTitle = beccaService.getNoteTitleForPath(notePathArray);
        }

        return {
            notePath: rn.notePath,
            noteId: noteId,
            noteTitle: title,
            notePathTitle: notePathTitle,
            highlightedNotePathTitle: isInvalid
                ? `<span class="invalid-recent-note">${utils.escapeHtml(notePathArray[notePathArray.length - 1])}</span> <span class="text-muted">(已失效)</span>`
                : utils.escapeHtml(notePathTitle || title || ""),
            icon: isInvalid ? "bx bx-error-circle" : (icon ?? "bx bx-note"),
            isInvalid: isInvalid
        };
    });
}

// Get the total number of notes
function getNotesCount(req: Request) {
    const notesCount = sql.getRow(
        /*sql*/`SELECT COUNT(*) AS count FROM notes WHERE isDeleted = 0;`,
    ) as { count: number };
    return notesCount.count;
}

export default {
    getAutocomplete,
    getNotesCount
};
