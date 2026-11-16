package com.saeropharm.game.draw;

import com.saeropharm.game.settings.SiteSettings;
import java.util.List;

public record DrawInput(List<CellView> cells, PityState pity, SiteSettings settings) {
}
