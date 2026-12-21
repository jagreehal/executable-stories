namespace ExecutableStories.Xunit
{
    /// <summary>
    /// One step of a statechart walkthrough: the event to send, and what it shows.
    /// </summary>
    public sealed record StatechartStep(string Event, string? Note = null);
}
