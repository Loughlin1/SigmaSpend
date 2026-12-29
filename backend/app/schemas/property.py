from typing import Annotated, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

Money = Annotated[float, Field(ge=0, le=100_000_000, allow_inf_nan=False)]
Percent = Annotated[float, Field(ge=0, le=100, allow_inf_nan=False)]

Rate = Annotated[float, Field(ge=0, le=25, allow_inf_nan=False)]
Month = Annotated[str, Field(pattern=r"^20\d{2}-(0[1-9]|1[0-2])$")]  # YYYY-MM


class PropertyJob(BaseModel):
    """A big job on a home you own, such as a new boiler: what it costs and when it's due."""
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: Annotated[str, Field(min_length=1, max_length=80)]
    cost: Money
    due: Month


class PropertyHome(BaseModel):
    """A home saved to compare: its price and what depends on the home rather than on you."""
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    name: Annotated[str, Field(min_length=1, max_length=80)]
    nation: Literal["england", "scotland", "wales"]
    price: Money
    furnishing: Money
    council_tax_monthly: Money
    utilities_monthly: Money
    insurance_monthly: Money
    service_charge_monthly: Money
    maintenance_pct: Annotated[float, Field(ge=0, le=20, allow_inf_nan=False)]


class PropertyPlan(BaseModel):
    """What you've chosen on the Property page. None means not chosen: the page then uses
    its own starting value, or your pay and balances."""
    model_config = ConfigDict(extra="forbid")

    view: Optional[Literal["buy", "own"]] = None  # which side of the page is showing

    # The home
    nation: Optional[Literal["england", "scotland", "wales"]] = None  # england includes Northern Ireland
    buyer: Optional[Literal["first_time", "mover", "additional"]] = None
    price: Optional[Money] = None

    # Cash to put towards it
    account_ids: Optional[List[int]] = Field(default=None, max_length=200)
    other_cash: Optional[Money] = None
    keep_back: Optional[Money] = None
    sale_proceeds: Optional[Money] = None  # left from selling your current home; counted when moving
    deposit: Optional[Money] = None

    # Income and borrowing
    partner_gross_yearly: Optional[Money] = None
    partner_net_monthly: Optional[Money] = None
    debts_monthly: Optional[Money] = None
    income_multiple: Optional[Annotated[float, Field(ge=1, le=10, allow_inf_nan=False)]] = None
    min_deposit_pct: Optional[Percent] = None
    rate_pct: Optional[Rate] = None
    term_years: Optional[Annotated[int, Field(ge=1, le=50)]] = None
    overpayment_monthly: Optional[Money] = None
    home_share_pct: Optional[Percent] = None

    # Buying costs
    legal_fees: Optional[Money] = None
    survey_fee: Optional[Money] = None
    mortgage_fees: Optional[Money] = None
    moving_costs: Optional[Money] = None
    furnishing: Optional[Money] = None

    # Owning costs
    council_tax_monthly: Optional[Money] = None
    utilities_monthly: Optional[Money] = None
    insurance_monthly: Optional[Money] = None
    service_charge_monthly: Optional[Money] = None
    maintenance_pct: Optional[Annotated[float, Field(ge=0, le=20, allow_inf_nan=False)]] = None
    current_home_monthly: Optional[Money] = None
    growth_pct: Optional[Annotated[float, Field(ge=-20, le=20, allow_inf_nan=False)]] = None

    # Homes to compare, saving up, and renting instead
    homes: Optional[List[PropertyHome]] = Field(default=None, max_length=3)
    home_name: Optional[Annotated[str, Field(max_length=80)]] = None  # the saved home that's open
    saving_monthly: Optional[Money] = None
    rent_monthly: Optional[Money] = None
    rent_growth_pct: Optional[Annotated[float, Field(ge=-20, le=20, allow_inf_nan=False)]] = None
    stay_years: Optional[Annotated[int, Field(ge=1, le=40)]] = None
    savings_return_pct: Optional[Annotated[float, Field(ge=-20, le=20, allow_inf_nan=False)]] = None
    selling_costs_pct: Optional[Annotated[float, Field(ge=0, le=20, allow_inf_nan=False)]] = None

    # A home you own: its mortgage and next deal
    own_value: Optional[Money] = None
    own_owed: Optional[Money] = None
    own_rate_pct: Optional[Rate] = None
    own_years_left: Optional[Annotated[float, Field(ge=0, le=50, allow_inf_nan=False)]] = None
    own_overpayment_monthly: Optional[Money] = None
    own_deal_ends: Optional[Month] = None
    own_new_rate_pct: Optional[Rate] = None

    # What it costs a month, and big jobs to save for
    own_council_tax_monthly: Optional[Money] = None
    own_utilities_monthly: Optional[Money] = None
    own_insurance_monthly: Optional[Money] = None
    own_service_charge_monthly: Optional[Money] = None
    own_repairs_monthly: Optional[Money] = None
    own_jobs: Optional[List[PropertyJob]] = Field(default=None, max_length=50)
    own_jobs_saved: Optional[Money] = None
