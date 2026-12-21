package dev.executablestories.junit5

/** One step of a statechart walkthrough: the event to send, and what it shows. */
data class StatechartStep
    @JvmOverloads
    constructor(
        val event: String,
        val note: String? = null,
    ) {
        internal fun toJson(): Map<String, String> =
            if (note == null) mapOf("event" to event) else mapOf("event" to event, "note" to note)
    }
