"use strict";

import BRecentNote from "../../becca/entities/brecent_note.js";
import sql from "../../services/sql.js";
import dateUtils from "../../services/date_utils.js";
import type { Request } from "express";

function addRecentNote(req: Request) {
    new BRecentNote({
        noteId: req.body.noteId,
        notePath: req.body.notePath
    }).save();

    if (Math.random() < 0.05) {
        // it's not necessary to run this every time ...
        const cutOffDate = dateUtils.utcDateTimeStr(new Date(Date.now() - 24 * 3600 * 1000));

        sql.execute(/*sql*/`DELETE FROM recent_notes WHERE utcDateCreated < ?`, [cutOffDate]);
    }
}

function getInvalidRecentNotes() {
    const invalidNotes = sql.getRows<{ noteId: string; notePath: string; utcDateCreated: string }>(
        /*sql*/`
        SELECT rn.noteId, rn.notePath, rn.utcDateCreated
        FROM recent_notes rn
        LEFT JOIN notes n ON rn.noteId = n.noteId
        WHERE n.noteId IS NULL OR n.isDeleted = 1
        ORDER BY rn.utcDateCreated DESC
        `
    );

    return invalidNotes;
}

function clearInvalidRecentNotes() {
    const deletedCount = sql.execute(
        /*sql*/`
        DELETE FROM recent_notes
        WHERE noteId NOT IN (SELECT noteId FROM notes WHERE isDeleted = 0)
        `
    );

    return {
        success: true,
        deletedCount: deletedCount
    };
}

function clearAllRecentNotes() {
    const deletedCount = sql.execute(/*sql*/`DELETE FROM recent_notes`);

    return {
        success: true,
        deletedCount: deletedCount
    };
}

export default {
    addRecentNote,
    getInvalidRecentNotes,
    clearInvalidRecentNotes,
    clearAllRecentNotes
};
