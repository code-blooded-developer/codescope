def count_needles(lines):
    """Count lines that contain the word needle."""
    total = 0
    for line in lines:
        if "needle" in line:
            total += 1
    return total
