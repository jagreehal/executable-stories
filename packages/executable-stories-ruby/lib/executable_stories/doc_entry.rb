# frozen_string_literal: true

module ExecutableStories
  module DocEntry
    module_function

    def note(text, children: nil)
      entry = { "kind" => "note", "text" => text, "phase" => "runtime" }
      apply_children(entry, children)
    end

    def tag(*names, children: nil)
      entry = { "kind" => "tag", "names" => names.flatten, "phase" => "runtime" }
      apply_children(entry, children)
    end

    def kv(label, value, children: nil)
      entry = { "kind" => "kv", "label" => label, "value" => value, "phase" => "runtime" }
      apply_children(entry, children)
    end

    def json_doc(label, value, children: nil)
      require "json"
      content = JSON.pretty_generate(value)
      entry = { "kind" => "code", "label" => label, "content" => content, "lang" => "json", "phase" => "runtime" }
      apply_children(entry, children)
    end

    def code(label, content, lang: nil, children: nil)
      entry = { "kind" => "code", "label" => label, "content" => content, "phase" => "runtime" }
      entry["lang"] = lang if lang
      apply_children(entry, children)
    end

    def table(label, columns, rows, children: nil)
      entry = { "kind" => "table", "label" => label, "columns" => columns, "rows" => rows, "phase" => "runtime" }
      apply_children(entry, children)
    end

    def link(label, url, children: nil)
      entry = { "kind" => "link", "label" => label, "url" => url, "phase" => "runtime" }
      apply_children(entry, children)
    end

    def section(title, markdown, children: nil)
      entry = { "kind" => "section", "title" => title, "markdown" => markdown, "phase" => "runtime" }
      apply_children(entry, children)
    end

    # player: true adds a play bar in the HTML report; a hash changes it.
    def mermaid(code, title: nil, player: nil, children: nil)
      entry = { "kind" => "mermaid", "code" => code, "phase" => "runtime" }
      entry["title"] = title if title
      entry["player"] = player unless player.nil?
      apply_children(entry, children)
    end

    def screenshot(path, alt: nil, children: nil)
      entry = { "kind" => "screenshot", "path" => path, "phase" => "runtime" }
      entry["alt"] = alt if alt
      apply_children(entry, children)
    end

    # An XState machine (its JSON definition) the report draws as a statechart.
    # walkthrough is a list of { event:, note: } steps.
    def statechart(machine, title: nil, walkthrough: nil, player: nil, children: nil)
      entry = { "kind" => "statechart", "machine" => machine, "phase" => "runtime" }
      entry["title"] = title if title
      entry["walkthrough"] = walkthrough if walkthrough
      entry["player"] = player unless player.nil?
      apply_children(entry, children)
    end

    def state(value, label: nil, children: nil)
      entry = { "kind" => "state", "value" => value, "phase" => "runtime" }
      entry["label"] = label if label
      apply_children(entry, children)
    end

    # Embedded HTML rendered inside an always-sandboxed iframe. Exactly one of
    # path/url/content must be set, or an ArgumentError is raised.
    def html(path: nil, url: nil, content: nil, title: nil, height: nil, children: nil)
      sources = [path, url, content].compact
      raise ArgumentError, "story.html requires exactly one of path, url, or content" unless sources.length == 1

      entry = { "kind" => "html", "phase" => "runtime" }
      entry["path"] = path if path
      entry["url"] = url if url
      entry["content"] = content if content
      entry["title"] = title if title
      entry["height"] = height unless height.nil?
      apply_children(entry, children)
    end

    def custom(type, data, children: nil)
      entry = { "kind" => "custom", "type" => type, "data" => data, "phase" => "runtime" }
      apply_children(entry, children)
    end

    def apply_children(entry, children)
      return entry unless children && !children.empty?

      entry["children"] = children.map { |c| c.is_a?(Hash) ? c : c.to_h }
      entry
    end
  end
end
