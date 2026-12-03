package com.sowad.noxstore

import com.sowad.noxstore.data.model.AppCategory
import org.junit.Assert.assertEquals
import org.junit.Test

class VersionComparisonTest {
    @Test
    fun categoryResolutionFallsBackSafely() {
        assertEquals(AppCategory.GAMES, AppCategory.fromLabel("Games"))
        assertEquals(AppCategory.AI_TOOLS, AppCategory.fromLabel("AI Tools"))
        assertEquals(AppCategory.TOOLS, AppCategory.fromLabel("Unknown"))
    }
}
